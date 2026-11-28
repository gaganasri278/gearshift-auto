import uuid
from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify, current_app, send_file
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from sqlalchemy.orm import joinedload, selectinload
from ..extensions import db
from ..models import Invoice, InvoiceItem, JobCard, Payment, User, Vehicle, Booking
from ..utils.auth import roles_required
from ..utils.notifications import create_notification
from ..utils.pdf_generator import generate_invoice_pdf
from ..services.payment_service import PaymentGatewayService
import io

invoices_bp = Blueprint('invoices', __name__)


def generate_unique_invoice_number():
    """Generates a human-readable, unique invoice identifier: INV-YYYYMMDD-XXXX."""
    date_str = datetime.now(timezone.utc).strftime('%Y%m%d')
    suffix = uuid.uuid4().hex[:4].upper()
    invoice_number = f"INV-{date_str}-{suffix}"
    while Invoice.query.filter_by(invoice_number=invoice_number).first() is not None:
        suffix = uuid.uuid4().hex[:4].upper()
        invoice_number = f"INV-{date_str}-{suffix}"
    return invoice_number


def generate_unique_payment_reference():
    """Generates unique payment transaction reference: PAY-YYYYMMDD-XXXX."""
    date_str = datetime.now(timezone.utc).strftime('%Y%m%d')
    suffix = uuid.uuid4().hex[:6].upper()
    return f"PAY-{date_str}-{suffix}"


# ==========================================
# 1. INVOICE LISTING & RETRIEVAL
# ==========================================

@invoices_bp.route('', methods=['GET'])
@jwt_required()
def list_invoices():
    """
    List invoices.
    - Customer: returns invoices for their own account only
    - Staff / Admin: returns workshop invoices with search and status filters
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    query = Invoice.query

    if role == 'customer':
        query = query.filter(Invoice.customer_id == current_user_id)
    else:
        # Staff and Admin filtering
        status = request.args.get('status')
        if status and status in Invoice.VALID_STATUSES:
            query = query.filter(Invoice.status == status)

        payment_status = request.args.get('payment_status')
        if payment_status and payment_status in Invoice.VALID_PAYMENT_STATUSES:
            query = query.filter(Invoice.payment_status == payment_status)

        job_card_id_param = request.args.get('job_card_id', type=int)
        if job_card_id_param:
            query = query.filter(Invoice.job_card_id == job_card_id_param)

        search = request.args.get('search', '').strip()
        if search:
            query = query.join(User, Invoice.customer_id == User.id).join(JobCard, Invoice.job_card_id == JobCard.id).filter(
                (Invoice.invoice_number.ilike(f"%{search}%")) |
                (JobCard.job_card_number.ilike(f"%{search}%")) |
                (User.full_name.ilike(f"%{search}%")) |
                (User.phone.ilike(f"%{search}%"))
            )

    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)

    pagination = query.options(
        joinedload(Invoice.customer),
        joinedload(Invoice.job_card).joinedload(JobCard.vehicle).joinedload(Vehicle.owner),
        joinedload(Invoice.job_card).joinedload(JobCard.booking),
        selectinload(Invoice.items),
        selectinload(Invoice.payments)
    ).order_by(Invoice.created_at.desc()).paginate(
        page=page, per_page=per_page, error_out=False
    )

    return jsonify({
        'success': True,
        'count': pagination.total,
        'total_pages': pagination.pages,
        'current_page': pagination.page,
        'data': [inv.to_dict() for inv in pagination.items]
    }), 200


@invoices_bp.route('/<int:invoice_id>', methods=['GET'])
@jwt_required()
def get_invoice_detail(invoice_id):
    """
    Get invoice details.
    - Customer: strictly verified to own account
    - Staff / Admin: full access
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    invoice = db.session.get(Invoice, invoice_id)
    if not invoice:
        return jsonify({'success': False, 'error': 'Invoice not found.'}), 404

    if role == 'customer' and invoice.customer_id != current_user_id:
        return jsonify({'success': False, 'error': 'Forbidden. You cannot view another customer\'s invoice.'}), 403

    return jsonify({
        'success': True,
        'data': invoice.to_dict()
    }), 200


@invoices_bp.route('/<int:invoice_id>/pdf', methods=['GET'])
@jwt_required()
def download_invoice_pdf(invoice_id):
    """
    Downloads or streams the commercial PDF invoice.
    Enforces customer ownership verification.
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    invoice = db.session.get(Invoice, invoice_id)
    if not invoice:
        return jsonify({'success': False, 'error': 'Invoice not found.'}), 404

    if role == 'customer' and invoice.customer_id != current_user_id:
        return jsonify({'success': False, 'error': 'Forbidden. You cannot download another customer\'s invoice.'}), 403

    try:
        pdf_bytes = generate_invoice_pdf(invoice, current_app.config)
        return send_file(
            io.BytesIO(pdf_bytes),
            mimetype='application/pdf',
            as_attachment=False,
            download_name=f"Invoice-{invoice.invoice_number}.pdf"
        )
    except Exception as e:
        current_app.logger.error(f"Failed to render invoice PDF: {e}")
        return jsonify({'success': False, 'error': 'Failed to generate PDF invoice.'}), 500


# ==========================================
# 2. INVOICE PREVIEW & GENERATION (STAFF / ADMIN)
# ==========================================

@invoices_bp.route('/preview/<int:job_card_id>', methods=['GET'])
@roles_required('staff', 'admin')
def preview_invoice_charges(job_card_id):
    """
    Computes a draft breakdown of billable items, taxes and totals for a completed job card
    before the invoice is formally issued.
    """
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    # Calculate monetary components using Python Decimal
    services = []
    services_total = Decimal('0.00')
    if job_card.booking:
        for bs in job_card.booking.booking_services:
            p = Decimal(str(bs.price_at_booking)).quantize(Decimal('0.01'))
            services_total += p
            services.append({
                'name': bs.service.name if bs.service else 'Service Package',
                'price': float(p),
                'quantity': 1
            })

    parts = []
    parts_total = Decimal('0.00')
    for part in job_card.parts:
        pt = Decimal(str(part.total_price)).quantize(Decimal('0.01'))
        parts_total += pt
        parts.append({
            'name': part.part_name,
            'part_number': part.part_number,
            'quantity': part.quantity,
            'unit_price': float(part.unit_price),
            'total_price': float(pt)
        })

    labor_total = Decimal(str(job_card.labour_charge or '0.00')).quantize(Decimal('0.01'))
    subtotal = services_total + parts_total + labor_total

    tax_rate = Decimal(str(current_app.config.get('DEFAULT_GST_RATE', '18.0'))).quantize(Decimal('0.01'))
    tax_amount = (subtotal * (tax_rate / Decimal('100.00'))).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    total_amount = subtotal + tax_amount

    existing_invoice = Invoice.query.filter_by(job_card_id=job_card.id).first()

    return jsonify({
        'success': True,
        'data': {
            'job_card_id': job_card.id,
            'job_card_number': job_card.job_card_number,
            'status': job_card.status,
            'is_completed': job_card.status == 'completed',
            'has_existing_invoice': existing_invoice is not None,
            'existing_invoice_number': existing_invoice.invoice_number if existing_invoice else None,
            'services': services,
            'services_total': float(services_total),
            'parts': parts,
            'parts_total': float(parts_total),
            'labor_total': float(labor_total),
            'labor_description': job_card.labour_description,
            'subtotal': float(subtotal),
            'tax_rate': float(tax_rate),
            'tax_amount': float(tax_amount),
            'discount_amount': 0.0,
            'total_amount': float(total_amount)
        }
    }), 200


@invoices_bp.route('/generate', methods=['POST'])
@roles_required('staff', 'admin')
def generate_invoice():
    """
    Generates and issues a formal commercial invoice from a completed job card.
    Guarantees decimal financial accuracy and enforces uniqueness.
    """
    data = request.get_json(silent=True) or {}
    job_card_id = data.get('job_card_id')

    if not job_card_id:
        return jsonify({'success': False, 'error': 'job_card_id is required.'}), 400

    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    # Enforce completed stage requirement
    if job_card.status != 'completed':
        return jsonify({
            'success': False,
            'error': f"Cannot generate invoice. Job card #{job_card.job_card_number} is in '{job_card.status}' stage. Vehicle service must be 'completed'."
        }), 400

    # Prevent duplicate invoices
    existing_invoice = Invoice.query.filter_by(job_card_id=job_card.id).first()
    if existing_invoice:
        return jsonify({
            'success': False,
            'error': f"Invoice #{existing_invoice.invoice_number} already exists for Job Card #{job_card.job_card_number}."
        }), 409

    # Determine customer ID from booking or vehicle owner
    customer_id = None
    if job_card.booking and job_card.booking.user_id:
        customer_id = job_card.booking.user_id
    elif job_card.vehicle and job_card.vehicle.user_id:
        customer_id = job_card.vehicle.user_id

    if not customer_id:
        return jsonify({'success': False, 'error': 'Cannot determine customer account for this job card.'}), 400

    # Financial Calculations using Python Decimal
    services_total = Decimal('0.00')
    line_items_data = []

    if job_card.booking:
        for bs in job_card.booking.booking_services:
            price = Decimal(str(bs.price_at_booking)).quantize(Decimal('0.01'))
            services_total += price
            service_title = bs.service.name if bs.service else 'Service Package'
            line_items_data.append({
                'item_type': 'service',
                'description': f"Package: {service_title}",
                'quantity': 1,
                'unit_price': price,
                'total_price': price
            })

    parts_total = Decimal('0.00')
    for part in job_card.parts:
        pt = Decimal(str(part.total_price)).quantize(Decimal('0.01'))
        up = Decimal(str(part.unit_price)).quantize(Decimal('0.01'))
        parts_total += pt
        part_desc = f"Part: {part.part_name}"
        if part.part_number:
            part_desc += f" ({part.part_number})"
        line_items_data.append({
            'item_type': 'part',
            'description': part_desc,
            'quantity': part.quantity,
            'unit_price': up,
            'total_price': pt
        })

    labor_total = Decimal(str(job_card.labour_charge or '0.00')).quantize(Decimal('0.01'))
    if labor_total > Decimal('0.00'):
        labor_desc = job_card.labour_description or 'Comprehensive workshop service labour'
        line_items_data.append({
            'item_type': 'labor',
            'description': f"Labour: {labor_desc}",
            'quantity': 1,
            'unit_price': labor_total,
            'total_price': labor_total
        })

    # Subtotal (Gross before discount)
    subtotal = services_total + parts_total + labor_total

    # Validate discount
    raw_discount = data.get('discount_amount', 0.0)
    try:
        discount = Decimal(str(raw_discount)).quantize(Decimal('0.01'))
        if discount < Decimal('0.00'):
            return jsonify({'success': False, 'error': 'Discount amount cannot be negative.'}), 400
        if discount > subtotal:
            return jsonify({'success': False, 'error': 'Discount cannot exceed subtotal amount.'}), 400
    except Exception:
        return jsonify({'success': False, 'error': 'Invalid discount amount format.'}), 400

    taxable_subtotal = subtotal - discount

    # Validate GST rate
    raw_tax_rate = data.get('tax_rate', current_app.config.get('DEFAULT_GST_RATE', 18.0))
    try:
        tax_rate = Decimal(str(raw_tax_rate)).quantize(Decimal('0.01'))
        if tax_rate < Decimal('0.00') or tax_rate > Decimal('100.00'):
            return jsonify({'success': False, 'error': 'Tax rate must be between 0% and 100%.'}), 400
    except Exception:
        return jsonify({'success': False, 'error': 'Invalid tax rate format.'}), 400

    tax_amount = (taxable_subtotal * (tax_rate / Decimal('100.00'))).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
    total_amount = taxable_subtotal + tax_amount

    # Create Invoice record
    invoice = Invoice(
        invoice_number=generate_unique_invoice_number(),
        job_card_id=job_card.id,
        customer_id=customer_id,
        labor_total=labor_total,
        parts_total=parts_total,
        subtotal=subtotal,
        discount_amount=discount,
        tax_rate=tax_rate,
        tax_amount=tax_amount,
        total_amount=total_amount,
        status='issued',
        payment_status='unpaid',
        payment_method=None,
        notes=data.get('notes', '').strip() or None
    )
    db.session.add(invoice)
    db.session.flush() # obtain invoice.id

    # Create Line Items
    for item_data in line_items_data:
        item = InvoiceItem(
            invoice_id=invoice.id,
            item_type=item_data['item_type'],
            description=item_data['description'],
            quantity=item_data['quantity'],
            unit_price=item_data['unit_price'],
            total_price=item_data['total_price']
        )
        db.session.add(item)

    # Dispatch notification to customer
    create_notification(
        user_id=customer_id,
        title=f"Tax Invoice Issued: #{invoice.invoice_number}",
        message=f"Commercial invoice #{invoice.invoice_number} for ₹{float(invoice.total_amount):,.2f} has been generated. Ready for review and settlement.",
        category='invoice',
        link_url='/invoices',
        entity_type='invoice',
        entity_id=invoice.id,
        idempotency_key=f"notif_invoice_issued_{invoice.id}"
    )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Invoice #{invoice.invoice_number} generated successfully.",
        'data': invoice.to_dict()
    }), 201


# ==========================================
# 3. PAYMENT GATEWAY & VERIFICATION
# ==========================================

@invoices_bp.route('/<int:invoice_id>/payments/order', methods=['POST'])
@jwt_required()
def create_payment_order(invoice_id):
    """
    Creates a payment gateway order for an unpaid invoice.
    Enforces customer ownership verification.
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    invoice = db.session.get(Invoice, invoice_id)
    if not invoice:
        return jsonify({'success': False, 'error': 'Invoice not found.'}), 404

    if role == 'customer' and invoice.customer_id != current_user_id:
        return jsonify({'success': False, 'error': 'Forbidden. You cannot pay for another customer\'s invoice.'}), 403

    if invoice.payment_status == 'paid':
        return jsonify({'success': False, 'error': 'This invoice has already been paid in full.'}), 400

    if invoice.status == 'cancelled':
        return jsonify({'success': False, 'error': 'Cannot process payment for a cancelled invoice.'}), 400

    order_result = PaymentGatewayService.create_order(
        amount=invoice.total_amount,
        currency='INR',
        receipt=invoice.invoice_number,
        notes={'invoice_id': invoice.id, 'customer_id': invoice.customer_id}
    )

    if not order_result.get('success'):
        return jsonify({'success': False, 'error': order_result.get('error', 'Payment gateway order failed.')}), 502

    # Record pending payment transaction
    payment = Payment(
        payment_reference=generate_unique_payment_reference(),
        invoice_id=invoice.id,
        customer_id=invoice.customer_id,
        amount=invoice.total_amount,
        currency='INR',
        payment_method='gateway',
        payment_status='pending',
        gateway_order_id=order_result.get('gateway_order_id'),
        transaction_notes=f"Order initiated: {order_result.get('gateway_order_id')}"
    )
    db.session.add(payment)
    db.session.commit()

    order_result['payment_reference'] = payment.payment_reference
    order_result['invoice_number'] = invoice.invoice_number

    return jsonify({
        'success': True,
        'data': order_result
    }), 200


@invoices_bp.route('/payments/verify', methods=['POST'])
@jwt_required()
def verify_payment():
    """
    Verifies payment signature and marks the invoice as paid.
    Idempotent and safe against duplicate submissions.
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    data = request.get_json(silent=True) or {}
    payment_ref = data.get('payment_reference')
    gateway_order_id = data.get('gateway_order_id')
    gateway_payment_id = data.get('gateway_payment_id')
    gateway_signature = data.get('gateway_signature', '')
    payment_method = data.get('payment_method', 'gateway')

    if not gateway_order_id or not gateway_payment_id:
        return jsonify({'success': False, 'error': 'gateway_order_id and gateway_payment_id are required.'}), 400

    payment = None
    if payment_ref:
        payment = Payment.query.filter_by(payment_reference=payment_ref).first()
    if not payment:
        payment = Payment.query.filter_by(gateway_order_id=gateway_order_id).order_by(Payment.created_at.desc()).first()

    if not payment:
        return jsonify({'success': False, 'error': 'Payment transaction record not found.'}), 404

    if role == 'customer' and payment.customer_id != current_user_id:
        return jsonify({'success': False, 'error': 'Forbidden.'}), 403

    # Idempotent check
    if payment.payment_status == 'successful' and payment.invoice.payment_status == 'paid':
        return jsonify({
            'success': True,
            'message': 'Payment already verified and settled.',
            'data': payment.to_dict()
        }), 200

    # Gateway Configuration Check
    if not PaymentGatewayService.is_gateway_configured():
        payment.payment_status = 'failed'
        payment.transaction_notes = f"Attempted online verification without configured gateway keys at {datetime.now(timezone.utc).isoformat()}"
        db.session.commit()
        return jsonify({
            'success': False,
            'error': 'Online payment gateway is not configured in this environment. Live online payments cannot be verified. Please settle offline via workshop counter.'
        }), 400

    # Cryptographic Signature Verification
    is_valid = PaymentGatewayService.verify_payment_signature(
        order_id=gateway_order_id,
        payment_id=gateway_payment_id,
        signature=gateway_signature
    )

    if not is_valid:
        payment.payment_status = 'failed'
        payment.gateway_payment_id = gateway_payment_id
        payment.transaction_notes = f"Signature verification failed at {datetime.now(timezone.utc).isoformat()}"
        db.session.commit()
        return jsonify({'success': False, 'error': 'Cryptographic payment verification failed. Unauthorized signature.'}), 400

    # Mark payment successful
    payment.payment_status = 'successful'
    payment.gateway_payment_id = gateway_payment_id
    payment.gateway_signature = gateway_signature
    payment.payment_method = payment_method
    payment.transaction_notes = f"Payment verified successfully at {datetime.now(timezone.utc).isoformat()}"

    # Update invoice
    invoice = payment.invoice
    invoice.payment_status = 'paid'
    invoice.payment_method = payment_method
    invoice.paid_at = datetime.now(timezone.utc)

    # Dispatch notification
    create_notification(
        user_id=invoice.customer_id,
        title=f"Payment Received: ₹{float(payment.amount):,.2f}",
        message=f"Your payment for Invoice #{invoice.invoice_number} has been verified successfully. Receipt reference: {payment.payment_reference}.",
        category='payment',
        link_url='/invoices',
        entity_type='payment',
        entity_id=payment.id,
        idempotency_key=f"notif_payment_online_{payment.id}"
    )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Payment of ₹{float(payment.amount):,.2f} verified successfully.",
        'data': payment.to_dict()
    }), 200


@invoices_bp.route('/<int:invoice_id>/payments/record-offline', methods=['POST'])
@roles_required('staff', 'admin')
def record_offline_payment(invoice_id):
    """
    Allows authorized staff or admin to record a verified offline payment
    (e.g., cash at billing counter, physical card POS swipe, direct UPI to workshop QR).
    """
    current_user_id = int(get_jwt_identity())
    invoice = db.session.get(Invoice, invoice_id)
    if not invoice:
        return jsonify({'success': False, 'error': 'Invoice not found.'}), 404

    if invoice.payment_status == 'paid':
        return jsonify({'success': False, 'error': 'Invoice is already settled in full.'}), 400

    if invoice.status == 'cancelled':
        return jsonify({'success': False, 'error': 'Cannot record payment on a cancelled invoice.'}), 400

    data = request.get_json(silent=True) or {}
    payment_method = (data.get('payment_method') or 'cash').lower().strip()
    notes = data.get('transaction_notes', '').strip()

    valid_offline_methods = ('cash', 'card', 'upi', 'netbanking')
    if payment_method not in valid_offline_methods:
        return jsonify({
            'success': False,
            'error': f"Invalid offline payment method '{payment_method}'. Allowed: {', '.join(valid_offline_methods)}."
        }), 400

    if not notes:
        return jsonify({'success': False, 'error': 'transaction_notes (receipt / transaction reference) is required.'}), 400

    # Create successful Payment transaction
    payment = Payment(
        payment_reference=generate_unique_payment_reference(),
        invoice_id=invoice.id,
        customer_id=invoice.customer_id,
        amount=invoice.total_amount,
        currency='INR',
        payment_method=payment_method,
        payment_status='successful',
        gateway_payment_id=f"OFFLINE-{uuid.uuid4().hex[:8].upper()}",
        transaction_notes=f"Authorized offline payment recorded by staff ID #{current_user_id}: {notes}",
        created_by_user_id=current_user_id
    )
    db.session.add(payment)

    invoice.payment_status = 'paid'
    invoice.payment_method = payment_method
    invoice.paid_at = datetime.now(timezone.utc)

    # Dispatch notification
    create_notification(
        user_id=invoice.customer_id,
        title=f"Counter Payment Settled: ₹{float(payment.amount):,.2f}",
        message=f"Offline payment for Invoice #{invoice.invoice_number} was confirmed at workshop desk ({payment_method.upper()}). Receipt is available for download.",
        category='payment',
        link_url='/invoices',
        entity_type='payment',
        entity_id=payment.id,
        idempotency_key=f"notif_payment_offline_{payment.id}"
    )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Offline payment of ₹{float(payment.amount):,.2f} recorded successfully.",
        'data': payment.to_dict()
    }), 200


@invoices_bp.route('/payments/webhook', methods=['POST'])
def payment_webhook():
    """
    Razorpay server-to-server webhook callback endpoint.
    Verifies signature and processes payment events idempotently.
    """
    signature = request.headers.get('X-Razorpay-Signature', '')
    payload_raw = request.get_data()

    if not PaymentGatewayService.verify_webhook_signature(payload_raw, signature):
        return jsonify({'success': False, 'error': 'Invalid webhook signature.'}), 400

    data = request.get_json(silent=True) or {}
    event = data.get('event')

    if event == 'payment.captured':
        payment_entity = data.get('payload', {}).get('payment', {}).get('entity', {})
        gateway_order_id = payment_entity.get('order_id')
        gateway_payment_id = payment_entity.get('id')

        if gateway_order_id:
            payment = Payment.query.filter_by(gateway_order_id=gateway_order_id).first()
            if payment and payment.payment_status != 'successful':
                payment.payment_status = 'successful'
                payment.gateway_payment_id = gateway_payment_id
                payment.invoice.payment_status = 'paid'
                payment.invoice.paid_at = datetime.now(timezone.utc)
                db.session.commit()

    return jsonify({'success': True, 'message': 'Webhook received.'}), 200


# ==========================================
# 4. PAYMENT TRANSACTIONS LISTING
# ==========================================

@invoices_bp.route('/payments', methods=['GET'])
@jwt_required()
def list_payments():
    """
    List payment transactions.
    - Customer: their own payments
    - Staff / Admin: all workshop payments
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    query = Payment.query

    if role == 'customer':
        query = query.filter(Payment.customer_id == current_user_id)
    else:
        status = request.args.get('status')
        if status:
            query = query.filter(Payment.payment_status == status)
        method = request.args.get('method')
        if method:
            query = query.filter(Payment.payment_method == method)

    payments = query.order_by(Payment.created_at.desc()).all()

    return jsonify({
        'success': True,
        'count': len(payments),
        'data': [p.to_dict() for p in payments]
    }), 200
