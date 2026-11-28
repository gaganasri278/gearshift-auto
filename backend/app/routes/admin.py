import math
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from sqlalchemy import func
from sqlalchemy.orm import joinedload, selectinload
from ..extensions import db
from ..models.user import User
from ..models.vehicle import Vehicle
from ..models.booking import Booking, BookingService
from ..models.job_card import JobCard, JobCardPart
from ..models.service import ServiceCategory, Service
from ..models.invoice import Invoice, InvoiceItem
from ..models.payment import Payment
from ..utils.auth import roles_required

admin_bp = Blueprint('admin', __name__)


# ==============================================================================
# 1. ADMIN DASHBOARD & OPERATIONAL STATISTICS
# ==============================================================================

@admin_bp.route('/dashboard', methods=['GET'])
@roles_required('admin')
def get_admin_dashboard():
    """Retrieve comprehensive workshop-wide operational metrics and statistics."""
    # 1. Grouped user counts (customer vs staff/admin)
    user_counts = dict(
        db.session.query(User.role, func.count(User.id)).group_by(User.role).all()
    )
    total_customers = user_counts.get('customer', 0)
    total_staff = user_counts.get('staff', 0) + user_counts.get('admin', 0)

    # 2. Total vehicles
    total_vehicles = db.session.query(func.count(Vehicle.id)).scalar() or 0

    # 3. Grouped booking status counts
    booking_counts = dict(
        db.session.query(Booking.status, func.count(Booking.id)).group_by(Booking.status).all()
    )
    total_bookings = sum(booking_counts.values())
    pending_bookings = booking_counts.get('pending', 0)
    confirmed_bookings = booking_counts.get('confirmed', 0)
    in_progress_bookings = booking_counts.get('in_progress', 0)
    completed_bookings = booking_counts.get('completed', 0)
    cancelled_bookings = booking_counts.get('cancelled', 0) + booking_counts.get('rejected', 0)

    # 4. Active job cards count
    active_job_cards = db.session.query(func.count(JobCard.id))\
        .filter(JobCard.status != 'completed').scalar() or 0

    # 5. Direct SQL aggregate calculations for total revenue (INR)
    # Revenue = (Price snapshots of completed bookings) + (Labour & Parts of completed job cards)
    completed_booking_revenue = float(
        db.session.query(func.sum(BookingService.price_at_booking))\
            .join(Booking, BookingService.booking_id == Booking.id)\
            .filter(Booking.status == 'completed').scalar() or 0.0
    )

    completed_job_card_labour = float(
        db.session.query(func.sum(JobCard.labour_charge))\
            .filter(JobCard.status == 'completed').scalar() or 0.0
    )

    completed_job_card_parts = float(
        db.session.query(func.sum(JobCardPart.unit_price * JobCardPart.quantity))\
            .join(JobCard, JobCardPart.job_card_id == JobCard.id)\
            .filter(JobCard.status == 'completed').scalar() or 0.0
    )

    total_revenue = completed_booking_revenue + completed_job_card_labour + completed_job_card_parts

    # 6. Invoices & Payments summary
    invoice_counts = dict(
        db.session.query(Invoice.payment_status, func.count(Invoice.id)).group_by(Invoice.payment_status).all()
    )
    total_invoices = sum(invoice_counts.values())
    paid_invoices = invoice_counts.get('paid', 0)
    unpaid_invoices = invoice_counts.get('unpaid', 0)

    realized_payment_revenue = float(db.session.query(func.sum(Payment.amount))\
        .filter(Payment.payment_status == 'successful').scalar() or 0.0)

    # 7. Recent 6 bookings with eager loading
    recent_bookings = Booking.query.options(
        joinedload(Booking.customer),
        joinedload(Booking.vehicle),
        joinedload(Booking.job_card),
        selectinload(Booking.booking_services).joinedload(BookingService.service)
    ).order_by(Booking.created_at.desc()).limit(6).all()

    # 8. Recent 5 registered users
    recent_users = User.query.order_by(User.created_at.desc()).limit(5).all()

    # 9. Category breakdown with single aggregated SQL query
    cat_counts = db.session.query(
        ServiceCategory.id,
        ServiceCategory.name,
        func.count(Service.id).label('services_count')
    ).outerjoin(Service, Service.category_id == ServiceCategory.id)\
     .group_by(ServiceCategory.id, ServiceCategory.name)\
     .order_by(ServiceCategory.name.asc()).all()

    category_distribution = [
        {
            'category_id': cid,
            'name': cname,
            'services_count': scnt
        }
        for cid, cname, scnt in cat_counts
    ]

    return jsonify({
        'success': True,
        'metrics': {
            'total_customers': total_customers,
            'total_staff': total_staff,
            'total_vehicles': total_vehicles,
            'total_bookings': total_bookings,
            'pending_bookings': pending_bookings,
            'confirmed_bookings': confirmed_bookings,
            'in_progress_bookings': in_progress_bookings,
            'completed_bookings': completed_bookings,
            'cancelled_bookings': cancelled_bookings,
            'active_job_cards': active_job_cards,
            'total_revenue': round(total_revenue, 2),
            'realized_payment_revenue': round(realized_payment_revenue, 2),
            'total_invoices': total_invoices,
            'paid_invoices': paid_invoices,
            'unpaid_invoices': unpaid_invoices,
            'currency': 'INR',
            'currency_symbol': '₹',
            'gst_rate': 18.0
        },
        'recent_bookings': [b.to_dict() for b in recent_bookings],
        'recent_users': [u.to_dict() for u in recent_users],
        'category_distribution': category_distribution
    }), 200


# ==============================================================================
# 2. CUSTOMER MANAGEMENT
# ==============================================================================

@admin_bp.route('/customers', methods=['GET'])
@roles_required('admin')
def list_customers():
    """Retrieve paginated list of customers with search and status filtering."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 10, type=int)
    search = request.args.get('search', '').strip()
    status = request.args.get('status', 'all').strip().lower()

    query = User.query.filter_by(role='customer')

    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            db.or_(
                User.full_name.ilike(search_pattern),
                User.email.ilike(search_pattern),
                User.phone.ilike(search_pattern)
            )
        )

    if status == 'active':
        query = query.filter_by(is_active=True)
    elif status == 'inactive':
        query = query.filter_by(is_active=False)

    total = query.count()
    users = query.order_by(User.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()

    data = []
    for u in users:
        item = u.to_dict()
        item['vehicles_count'] = len(u.vehicles)
        item['bookings_count'] = len(u.bookings)
        data.append(item)

    return jsonify({
        'success': True,
        'data': data,
        'pagination': {
            'page': page,
            'per_page': per_page,
            'total': total,
            'total_pages': math.ceil(total / per_page) if per_page > 0 else 1
        }
    }), 200


@admin_bp.route('/customers/<int:user_id>', methods=['GET'])
@roles_required('admin')
def get_customer_details(user_id):
    """Retrieve full customer profile including registered vehicles and bookings."""
    user = db.session.get(User, user_id)
    if not user or user.role != 'customer':
        return jsonify({'success': False, 'error': 'Customer not found'}), 404

    vehicles = [v.to_dict() for v in user.vehicles]
    bookings = [b.to_dict() for b in user.bookings]

    customer_data = user.to_dict()
    customer_data['vehicles'] = vehicles
    customer_data['bookings'] = bookings

    return jsonify({
        'success': True,
        'data': customer_data
    }), 200


@admin_bp.route('/customers/<int:user_id>/status', methods=['PATCH'])
@roles_required('admin')
def toggle_customer_status(user_id):
    """Activate or deactivate a customer account."""
    user = db.session.get(User, user_id)
    if not user or user.role != 'customer':
        return jsonify({'success': False, 'error': 'Customer not found'}), 404

    data = request.get_json(silent=True) or {}
    if 'is_active' in data:
        user.is_active = bool(data['is_active'])
    else:
        user.is_active = not user.is_active

    if not user.is_active:
        user.token_valid_after = datetime.now(timezone.utc)

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Customer account has been {'activated' if user.is_active else 'suspended'}.",
        'data': user.to_dict()
    }), 200


# ==============================================================================
# 3. WORKSHOP STAFF & MECHANIC MANAGEMENT
# ==============================================================================

@admin_bp.route('/staff', methods=['GET'])
@roles_required('admin')
def list_staff():
    """Retrieve workshop staff and mechanics with workload statistics."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 10, type=int)
    search = request.args.get('search', '').strip()
    role_filter = request.args.get('role', 'all').strip().lower()

    query = User.query.filter(User.role.in_(['staff', 'admin']))

    if role_filter in ('staff', 'admin'):
        query = query.filter_by(role=role_filter)

    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            db.or_(
                User.full_name.ilike(search_pattern),
                User.email.ilike(search_pattern),
                User.phone.ilike(search_pattern)
            )
        )

    total = query.count()
    staff_members = query.order_by(User.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()

    data = []
    for s in staff_members:
        item = s.to_dict()
        # Count active job cards assigned to this mechanic
        active_jobs = JobCard.query.filter(
            JobCard.mechanic_id == s.id,
            JobCard.status != 'completed'
        ).count()
        item['active_jobs_count'] = active_jobs
        data.append(item)

    return jsonify({
        'success': True,
        'data': data,
        'pagination': {
            'page': page,
            'per_page': per_page,
            'total': total,
            'total_pages': math.ceil(total / per_page) if per_page > 0 else 1
        }
    }), 200


@admin_bp.route('/staff', methods=['POST'])
@roles_required('admin')
def create_staff_user():
    """Create a new workshop staff or administrator account."""
    data = request.get_json(silent=True)
    if not data:
        return jsonify({'success': False, 'error': 'Request payload must be valid JSON'}), 400

    email = (data.get('email') or '').strip().lower()
    full_name = (data.get('full_name') or '').strip()
    phone = (data.get('phone') or '').strip()
    password = data.get('password', '')
    role = (data.get('role') or 'staff').strip().lower()

    if not email or '@' not in email:
        return jsonify({'success': False, 'error': 'Valid email is required'}), 400
    if not full_name or len(full_name) < 2:
        return jsonify({'success': False, 'error': 'Full name is required (min 2 characters)'}), 400
    if not phone or len(phone) < 7:
        return jsonify({'success': False, 'error': 'Valid contact phone number is required'}), 400
    if not password or len(password) < 8:
        return jsonify({'success': False, 'error': 'Password must be at least 8 characters'}), 400
    if role not in ('staff', 'admin'):
        role = 'staff'

    if User.query.filter_by(email=email).first():
        return jsonify({'success': False, 'error': f"User with email '{email}' already exists"}), 409

    user = User(
        email=email,
        full_name=full_name,
        phone=phone,
        role=role,
        is_active=True
    )
    user.set_password(password)

    db.session.add(user)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Workshop {role.capitalize()} account created successfully",
        'data': user.to_dict()
    }), 201


@admin_bp.route('/staff/<int:user_id>', methods=['PUT'])
@roles_required('admin')
def update_staff_user(user_id):
    """Update staff or administrator profile and role."""
    current_admin_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user or user.role not in ('staff', 'admin'):
        return jsonify({'success': False, 'error': 'Staff member not found'}), 404

    data = request.get_json(silent=True) or {}

    if 'full_name' in data and len(data['full_name'].strip()) >= 2:
        user.full_name = data['full_name'].strip()
    if 'phone' in data and len(data['phone'].strip()) >= 7:
        user.phone = data['phone'].strip()
    if 'role' in data and data['role'] in ('staff', 'admin'):
        # Prevent current admin from demoting themselves
        if user.id == current_admin_id and data['role'] != 'admin':
            return jsonify({'success': False, 'error': 'You cannot revoke your own administrator role'}), 400
        user.role = data['role']
    if 'is_active' in data:
        # Prevent current admin from deactivating themselves
        if user.id == current_admin_id and not data['is_active']:
            return jsonify({'success': False, 'error': 'You cannot deactivate your own administrator account'}), 400
        user.is_active = bool(data['is_active'])
        if not user.is_active:
            user.token_valid_after = datetime.now(timezone.utc)

    if data.get('password'):
        if len(data['password']) >= 8:
            user.set_password(data['password'])
            user.token_valid_after = datetime.now(timezone.utc)
        else:
            return jsonify({'success': False, 'error': 'Password must be at least 8 characters'}), 400

    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Staff details updated successfully',
        'data': user.to_dict()
    }), 200


@admin_bp.route('/staff/<int:user_id>/status', methods=['PATCH'])
@roles_required('admin')
def toggle_staff_status(user_id):
    """Toggle active status for a staff account."""
    current_admin_id = int(get_jwt_identity())
    if user_id == current_admin_id:
        return jsonify({'success': False, 'error': 'You cannot deactivate your own account'}), 400

    user = db.session.get(User, user_id)
    if not user or user.role not in ('staff', 'admin'):
        return jsonify({'success': False, 'error': 'Staff member not found'}), 404

    data = request.get_json(silent=True) or {}
    if 'is_active' in data:
        user.is_active = bool(data['is_active'])
    else:
        user.is_active = not user.is_active

    if not user.is_active:
        user.token_valid_after = datetime.now(timezone.utc)

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Account has been {'activated' if user.is_active else 'suspended'}.",
        'data': user.to_dict()
    }), 200


# ==============================================================================
# 4. SERVICE CATEGORY & SERVICE PRICING MANAGEMENT
# ==============================================================================

@admin_bp.route('/categories', methods=['GET'])
@roles_required('admin')
def list_all_categories():
    """Retrieve all service categories including inactive categories."""
    categories = ServiceCategory.query.order_by(ServiceCategory.name.asc()).all()
    return jsonify({
        'success': True,
        'data': [c.to_dict() for c in categories]
    }), 200


@admin_bp.route('/categories', methods=['POST'])
@roles_required('admin')
def create_category():
    """Create a new service category."""
    data = request.get_json(silent=True)
    if not data or not (data.get('name') or '').strip():
        return jsonify({'success': False, 'error': 'Category name is required'}), 400

    name = data['name'].strip()
    if ServiceCategory.query.filter(ServiceCategory.name.ilike(name)).first():
        return jsonify({'success': False, 'error': f"Category '{name}' already exists"}), 409

    category = ServiceCategory(
        name=name,
        description=(data.get('description') or '').strip() or None,
        icon_name=(data.get('icon_name') or 'Wrench').strip(),
        is_active=bool(data.get('is_active', True))
    )
    db.session.add(category)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Category '{name}' created successfully",
        'data': category.to_dict()
    }), 201


@admin_bp.route('/categories/<int:category_id>', methods=['PUT'])
@roles_required('admin')
def update_category(category_id):
    """Update service category name, description, or active status."""
    category = db.session.get(ServiceCategory, category_id)
    if not category:
        return jsonify({'success': False, 'error': 'Category not found'}), 404

    data = request.get_json(silent=True) or {}
    if 'name' in data and data['name'].strip():
        new_name = data['name'].strip()
        existing = ServiceCategory.query.filter(ServiceCategory.name.ilike(new_name)).first()
        if existing and existing.id != category.id:
            return jsonify({'success': False, 'error': f"Category '{new_name}' already exists"}), 409
        category.name = new_name

    if 'description' in data:
        category.description = (data['description'] or '').strip() or None
    if 'icon_name' in data:
        category.icon_name = (data['icon_name'] or 'Wrench').strip()
    if 'is_active' in data:
        category.is_active = bool(data['is_active'])

    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Category updated successfully',
        'data': category.to_dict()
    }), 200


@admin_bp.route('/categories/<int:category_id>', methods=['DELETE'])
@roles_required('admin')
def delete_category(category_id):
    """Delete category if no services exist, or soft-deactivate."""
    category = db.session.get(ServiceCategory, category_id)
    if not category:
        return jsonify({'success': False, 'error': 'Category not found'}), 404

    if category.services and len(category.services) > 0:
        # Soft-deactivate if services are associated
        category.is_active = False
        db.session.commit()
        return jsonify({
            'success': True,
            'message': 'Category has associated services and was deactivated instead of permanently deleted.',
            'data': category.to_dict()
        }), 200

    db.session.delete(category)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Category permanently deleted'
    }), 200


@admin_bp.route('/services', methods=['GET'])
@roles_required('admin')
def list_all_services():
    """Retrieve all catalog services including inactive ones."""
    category_id = request.args.get('category_id', type=int)
    query = Service.query

    if category_id:
        query = query.filter_by(category_id=category_id)

    services = query.order_by(Service.name.asc()).all()

    return jsonify({
        'success': True,
        'data': [s.to_dict() for s in services]
    }), 200


@admin_bp.route('/services', methods=['POST'])
@roles_required('admin')
def create_admin_service():
    """Create a new service in the catalog with INR base pricing."""
    data = request.get_json(silent=True)
    if not data or not data.get('name') or not data.get('category_id') or data.get('base_price') is None:
        return jsonify({'success': False, 'error': 'Name, category_id, and base_price are required.'}), 400

    category = db.session.get(ServiceCategory, int(data['category_id']))
    if not category:
        return jsonify({'success': False, 'error': 'Selected service category does not exist'}), 404

    try:
        price_val = float(data['base_price'])
        if price_val < 0:
            return jsonify({'success': False, 'error': 'Base price cannot be negative'}), 400
    except (ValueError, TypeError):
        return jsonify({'success': False, 'error': 'Base price must be a valid number'}), 400

    service = Service(
        category_id=category.id,
        name=data['name'].strip(),
        description=(data.get('description') or '').strip() or None,
        base_price=price_val,
        estimated_hours=float(data.get('estimated_hours', 1.0)),
        is_active=bool(data.get('is_active', True))
    )
    db.session.add(service)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Service '{service.name}' added to catalog",
        'data': service.to_dict()
    }), 201


@admin_bp.route('/services/<int:service_id>', methods=['PUT'])
@roles_required('admin')
def update_admin_service(service_id):
    """Update service catalog details or pricing."""
    service = db.session.get(Service, service_id)
    if not service:
        return jsonify({'success': False, 'error': 'Service not found'}), 404

    data = request.get_json(silent=True) or {}

    if 'name' in data and data['name'].strip():
        service.name = data['name'].strip()
    if 'description' in data:
        service.description = (data['description'] or '').strip() or None
    if 'category_id' in data:
        category = db.session.get(ServiceCategory, int(data['category_id']))
        if not category:
            return jsonify({'success': False, 'error': 'Category does not exist'}), 404
        service.category_id = category.id
    if 'base_price' in data:
        try:
            price_val = float(data['base_price'])
            if price_val < 0:
                return jsonify({'success': False, 'error': 'Base price cannot be negative'}), 400
            service.base_price = price_val
        except (ValueError, TypeError):
            return jsonify({'success': False, 'error': 'Base price must be a valid number'}), 400
    if 'estimated_hours' in data:
        service.estimated_hours = float(data['estimated_hours'])
    if 'is_active' in data:
        service.is_active = bool(data['is_active'])

    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Service updated successfully',
        'data': service.to_dict()
    }), 200


@admin_bp.route('/services/<int:service_id>', methods=['DELETE'])
@roles_required('admin')
def delete_admin_service(service_id):
    """Soft-deactivate a service from the catalog."""
    service = db.session.get(Service, service_id)
    if not service:
        return jsonify({'success': False, 'error': 'Service not found'}), 404

    service.is_active = False
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Service '{service.name}' deactivated from catalog",
        'data': service.to_dict()
    }), 200


# ==============================================================================
# 5. WORKSHOP-WIDE BOOKINGS MANAGEMENT
# ==============================================================================

@admin_bp.route('/bookings', methods=['GET'])
@roles_required('admin')
def list_all_bookings():
    """Workshop-wide booking search, filters, and pagination."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 10, type=int)
    search = request.args.get('search', '').strip()
    status = request.args.get('status', 'all').strip().lower()
    date_filter = request.args.get('date', '').strip()

    query = Booking.query

    if status != 'all' and status in Booking.VALID_STATUSES:
        query = query.filter_by(status=status)

    if date_filter:
        try:
            parsed_date = datetime.strptime(date_filter, '%Y-%m-%d').date()
            query = query.filter_by(scheduled_date=parsed_date)
        except ValueError:
            pass

    if search:
        search_pattern = f"%{search}%"
        query = query.join(Vehicle, Booking.vehicle_id == Vehicle.id, isouter=True)\
                     .join(User, Booking.user_id == User.id, isouter=True)\
                     .filter(
                         db.or_(
                             Booking.booking_number.ilike(search_pattern),
                             Vehicle.license_plate.ilike(search_pattern),
                             User.full_name.ilike(search_pattern),
                             User.email.ilike(search_pattern)
                         )
                     )

    total = query.count()
    bookings = query.options(
        joinedload(Booking.customer),
        joinedload(Booking.vehicle),
        joinedload(Booking.job_card),
        selectinload(Booking.booking_services).joinedload(BookingService.service)
    ).order_by(Booking.scheduled_date.desc(), Booking.created_at.desc())\
                    .offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        'success': True,
        'data': [b.to_dict() for b in bookings],
        'pagination': {
            'page': page,
            'per_page': per_page,
            'total': total,
            'total_pages': math.ceil(total / per_page) if per_page > 0 else 1
        }
    }), 200


@admin_bp.route('/bookings/<int:booking_id>/status', methods=['PATCH'])
@roles_required('admin')
def update_booking_status_override(booking_id):
    """Administrator override for booking status (accept, cancel, reject)."""
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({'success': False, 'error': 'Booking not found'}), 404

    data = request.get_json(silent=True) or {}
    new_status = (data.get('status') or '').strip().lower()
    reason = (data.get('reason') or '').strip()

    if new_status not in Booking.VALID_STATUSES:
        return jsonify({'success': False, 'error': f"Invalid status: '{new_status}'"}), 400

    if new_status == 'rejected' and not reason:
        return jsonify({'success': False, 'error': 'Rejection reason is mandatory'}), 400

    booking.status = new_status
    if reason:
        if new_status == 'rejected':
            booking.rejection_reason = reason
        elif new_status == 'cancelled':
            booking.cancellation_reason = reason

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Booking status updated to {new_status}",
        'data': booking.to_dict()
    }), 200


# ==============================================================================
# 6. INVOICE & PAYMENT MANAGEMENT
# ==============================================================================

@admin_bp.route('/invoices', methods=['GET'])
@roles_required('admin')
def get_admin_invoices():
    """Retrieve all workshop invoices with filtering, search, and pagination."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status')
    payment_status = request.args.get('payment_status')
    search = request.args.get('search', '').strip()

    query = Invoice.query

    if status and status in Invoice.VALID_STATUSES:
        query = query.filter(Invoice.status == status)

    if payment_status and payment_status in Invoice.VALID_PAYMENT_STATUSES:
        query = query.filter(Invoice.payment_status == payment_status)

    if search:
        query = query.join(User, Invoice.customer_id == User.id).filter(
            (Invoice.invoice_number.ilike(f"%{search}%")) |
            (User.full_name.ilike(f"%{search}%")) |
            (User.phone.ilike(f"%{search}%"))
        )

    total = query.count()
    invoices = query.options(
        joinedload(Invoice.customer),
        joinedload(Invoice.job_card).joinedload(JobCard.vehicle).joinedload(Vehicle.owner),
        joinedload(Invoice.job_card).joinedload(JobCard.booking),
        selectinload(Invoice.items),
        selectinload(Invoice.payments)
    ).order_by(Invoice.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        'success': True,
        'data': [inv.to_dict() for inv in invoices],
        'pagination': {
            'page': page,
            'per_page': per_page,
            'total': total,
            'total_pages': math.ceil(total / per_page) if per_page > 0 else 1
        }
    }), 200


@admin_bp.route('/invoices/<int:invoice_id>', methods=['GET'])
@roles_required('admin')
def get_admin_invoice_detail(invoice_id):
    """Retrieve full details for an invoice."""
    invoice = db.session.get(Invoice, invoice_id)
    if not invoice:
        return jsonify({'success': False, 'error': 'Invoice not found.'}), 404

    return jsonify({
        'success': True,
        'data': invoice.to_dict()
    }), 200


@admin_bp.route('/invoices/<int:invoice_id>/status', methods=['PATCH'])
@roles_required('admin')
def cancel_admin_invoice(invoice_id):
    """Administrator cancellation of an invoice with required audit reason."""
    invoice = db.session.get(Invoice, invoice_id)
    if not invoice:
        return jsonify({'success': False, 'error': 'Invoice not found.'}), 404

    data = request.get_json(silent=True) or {}
    new_status = (data.get('status') or '').strip().lower()
    reason = (data.get('reason') or '').strip()

    if new_status != 'cancelled':
        return jsonify({'success': False, 'error': "Only cancellation is supported via this endpoint."}), 400

    if not reason:
        return jsonify({'success': False, 'error': 'Cancellation reason is mandatory for financial auditing.'}), 400

    if invoice.payment_status == 'paid':
        return jsonify({'success': False, 'error': 'Cannot cancel an invoice that has already been paid.'}), 400

    invoice.status = 'cancelled'
    invoice.notes = f"{invoice.notes or ''}\n[CANCELLED by Admin]: {reason}".strip()
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Invoice #{invoice.invoice_number} cancelled successfully.",
        'data': invoice.to_dict()
    }), 200


@admin_bp.route('/payments', methods=['GET'])
@roles_required('admin')
def get_admin_payments():
    """Retrieve all payment records with filters and pagination."""
    page = request.args.get('page', 1, type=int)
    per_page = request.args.get('per_page', 20, type=int)
    status = request.args.get('status')
    method = request.args.get('method')
    search = request.args.get('search', '').strip()

    query = Payment.query

    if status and status in Payment.VALID_STATUSES:
        query = query.filter(Payment.payment_status == status)

    if method and method in Payment.VALID_PAYMENT_METHODS:
        query = query.filter(Payment.payment_method == method)

    if search:
        query = query.join(User, Payment.customer_id == User.id).join(Invoice, Payment.invoice_id == Invoice.id).filter(
            (Payment.payment_reference.ilike(f"%{search}%")) |
            (Invoice.invoice_number.ilike(f"%{search}%")) |
            (User.full_name.ilike(f"%{search}%"))
        )

    total = query.count()
    payments = query.order_by(Payment.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()

    return jsonify({
        'success': True,
        'data': [p.to_dict() for p in payments],
        'pagination': {
            'page': page,
            'per_page': per_page,
            'total': total,
            'total_pages': math.ceil(total / per_page) if per_page > 0 else 1
        }
    }), 200

