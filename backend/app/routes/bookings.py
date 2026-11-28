import os
import secrets
from datetime import datetime, date, timezone
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload, selectinload
from ..extensions import db
from ..models.booking import Booking, BookingService, SlotLock
from ..models.vehicle import Vehicle
from ..models.service import Service
from ..utils.auth import check_resource_ownership, roles_required
from ..utils.notifications import create_notification

bookings_bp = Blueprint('bookings', __name__)

STANDARD_SLOTS = [
    '09:00 - 11:00',
    '11:00 - 13:00',
    '14:00 - 16:00',
    '16:00 - 18:00'
]

def get_slot_capacity():
    """Workshop slot capacity from environment variable (default: 3 concurrent jobs)."""
    try:
        return int(os.getenv('WORKSHOP_SLOT_CAPACITY', 3))
    except (ValueError, TypeError):
        return 3


def generate_booking_reference(scheduled_date):
    """Generates unique booking reference e.g., BK-20261201-9F2B."""
    date_str = scheduled_date.strftime('%Y%m%d')
    random_hex = secrets.token_hex(2).upper()
    return f"BK-{date_str}-{random_hex}"


@bookings_bp.route('/slots', methods=['GET'])
@jwt_required()
def get_available_slots():
    """
    Returns slot availability and remaining capacity for a given date.
    Query param: ?date=YYYY-MM-DD
    Cancelled and rejected bookings do NOT consume capacity.
    """
    date_str = request.args.get('date')
    if not date_str:
        return jsonify({'success': False, 'error': 'Date query parameter is required (YYYY-MM-DD).'}), 400

    try:
        query_date = datetime.strptime(date_str, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({'success': False, 'error': 'Invalid date format. Expected YYYY-MM-DD.'}), 400

    today = date.today()
    if query_date < today:
        return jsonify({'success': False, 'error': 'Cannot query or book appointment dates in the past.'}), 400

    capacity = get_slot_capacity()
    slots_status = []

    for slot in STANDARD_SLOTS:
        # Count active bookings for slot (ignoring cancelled and rejected)
        active_count = Booking.query.filter(
            Booking.scheduled_date == query_date,
            Booking.scheduled_slot == slot,
            Booking.status.notin_(['cancelled', 'rejected'])
        ).count()

        available_spots = max(0, capacity - active_count)
        slots_status.append({
            'slot': slot,
            'capacity': capacity,
            'booked_count': active_count,
            'available_spots': available_spots,
            'is_available': available_spots > 0
        })

    return jsonify({
        'success': True,
        'date': query_date.isoformat(),
        'slots': slots_status
    }), 200


@bookings_bp.route('', methods=['GET'])
@jwt_required()
def list_bookings():
    """List bookings. Customers see only their own; Staff/Admin see all."""
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    query = Booking.query

    if role == 'customer':
        query = query.filter_by(user_id=current_user_id)
    else:
        # Admin or staff can optionally filter by customer user_id
        user_id_param = request.args.get('user_id', type=int)
        if user_id_param:
            query = query.filter_by(user_id=user_id_param)

    # Optional status filter
    status_filter = request.args.get('status')
    if status_filter and status_filter in Booking.VALID_STATUSES:
        query = query.filter_by(status=status_filter)

    bookings = query.options(
        joinedload(Booking.customer),
        joinedload(Booking.vehicle),
        joinedload(Booking.job_card),
        selectinload(Booking.booking_services).joinedload(BookingService.service)
    ).order_by(Booking.scheduled_date.desc(), Booking.created_at.desc()).all()

    return jsonify({
        'success': True,
        'count': len(bookings),
        'data': [b.to_dict() for b in bookings]
    }), 200


@bookings_bp.route('', methods=['POST'])
@jwt_required()
def create_booking():
    """
    Creates a new service appointment booking with:
    - Enforced vehicle ownership
    - Transactional execution
    - Multiple service selection with price locking
    - Slot capacity and double-booking checks
    - Past-date rejection
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    data = request.get_json(silent=True)
    if not data:
        return jsonify({'success': False, 'error': 'Invalid JSON request payload.'}), 400

    vehicle_id = data.get('vehicle_id')
    date_str = data.get('scheduled_date')
    slot = data.get('scheduled_slot')
    service_ids = data.get('service_ids', [])
    customer_notes = data.get('customer_notes', '').strip()

    # 1. Basic field validations
    if not vehicle_id:
        return jsonify({'success': False, 'error': 'Vehicle selection is required.'}), 400
    if not date_str:
        return jsonify({'success': False, 'error': 'Scheduled date is required (YYYY-MM-DD).'}), 400
    if not slot or slot not in STANDARD_SLOTS:
        return jsonify({'success': False, 'error': f"Valid scheduled slot is required: {', '.join(STANDARD_SLOTS)}."}), 400
    if not service_ids or not isinstance(service_ids, list) or len(service_ids) == 0:
        return jsonify({'success': False, 'error': 'At least one service must be selected.'}), 400

    # 2. Date validation (Prevent booking in the past)
    try:
        scheduled_date = datetime.strptime(date_str, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({'success': False, 'error': 'Invalid date format. Expected YYYY-MM-DD.'}), 400

    if scheduled_date < date.today():
        return jsonify({'success': False, 'error': 'Cannot book service appointments in the past.'}), 400

    # 3. Vehicle validation & ownership enforcement
    vehicle = db.session.get(Vehicle, int(vehicle_id))
    if not vehicle:
        return jsonify({'success': False, 'error': 'Selected vehicle not found.'}), 404

    if role == 'customer' and vehicle.user_id != current_user_id:
        return jsonify({'success': False, 'error': 'Access denied: you can only book service for your own registered vehicles.'}), 403

    # 4. Service validation
    services = Service.query.filter(Service.id.in_(service_ids), Service.is_active == True).all()
    if len(services) != len(set(service_ids)):
        return jsonify({'success': False, 'error': 'One or more selected services are invalid or inactive.'}), 400

    # 5. Prevent double booking: check if this vehicle already has an active booking on this date & slot
    existing_vehicle_booking = Booking.query.filter(
        Booking.vehicle_id == vehicle.id,
        Booking.scheduled_date == scheduled_date,
        Booking.scheduled_slot == slot,
        Booking.status.notin_(['cancelled', 'rejected'])
    ).first()

    if existing_vehicle_booking:
        return jsonify({
            'success': False,
            'error': f"This vehicle already has a scheduled appointment on {scheduled_date} during slot {slot}."
        }), 409

    # 6. Concurrency-Safe Transaction: Pessimistic SlotLock + Atomic Sequence Assignment
    try:
        # Step A: Pessimistic Row Lock Acquisition on SlotLock
        # On MySQL InnoDB, with_for_update() executes 'SELECT ... FOR UPDATE' to acquire an
        # exclusive row lock held until transaction commit or rollback, serializing concurrent requests.
        slot_lock = db.session.query(SlotLock).filter_by(
            slot_date=scheduled_date,
            slot_name=slot
        ).with_for_update().first()

        if not slot_lock:
            # If lock row doesn't exist yet, create it safely inside a nested savepoint
            try:
                with db.session.begin_nested():
                    slot_lock = SlotLock(slot_date=scheduled_date, slot_name=slot)
                    db.session.add(slot_lock)
                    db.session.flush()
            except IntegrityError:
                pass  # A concurrent transaction inserted the lock row; re-fetch below

            slot_lock = db.session.query(SlotLock).filter_by(
                slot_date=scheduled_date,
                slot_name=slot
            ).with_for_update().first()

        # Step B: Capacity check and sequence assignment under transaction lock
        capacity = get_slot_capacity()
        active_bookings = Booking.query.filter(
            Booking.scheduled_date == scheduled_date,
            Booking.scheduled_slot == slot,
            Booking.status.notin_(['cancelled', 'rejected'])
        ).all()

        if len(active_bookings) >= capacity:
            return jsonify({
                'success': False,
                'error': f"Workshop slot '{slot}' on {scheduled_date} is fully booked ({len(active_bookings)}/{capacity}). Please choose another time slot."
            }), 409

        taken_sequences = {b.slot_sequence for b in active_bookings if b.slot_sequence is not None}
        available_sequences = [seq for seq in range(1, capacity + 1) if seq not in taken_sequences]
        chosen_sequence = available_sequences[0] if available_sequences else None

        if chosen_sequence is None:
            return jsonify({
                'success': False,
                'error': f"Workshop slot '{slot}' on {scheduled_date} is fully booked. Please choose another time slot."
            }), 409

        # Generate unique booking reference
        booking_number = generate_booking_reference(scheduled_date)
        while Booking.query.filter_by(booking_number=booking_number).first():
            booking_number = generate_booking_reference(scheduled_date)

        booking = Booking(
            booking_number=booking_number,
            user_id=vehicle.user_id,
            vehicle_id=vehicle.id,
            scheduled_date=scheduled_date,
            scheduled_slot=slot,
            slot_sequence=chosen_sequence,
            status='pending',
            customer_notes=customer_notes or None
        )
        db.session.add(booking)
        db.session.flush() # Populate booking.id

        # Attach services with locked price snapshots
        for service in services:
            bs = BookingService(
                booking_id=booking.id,
                service_id=service.id,
                price_at_booking=service.base_price # Store snapshot
            )
            db.session.add(bs)

        db.session.commit()

        return jsonify({
            'success': True,
            'message': 'Service appointment booked successfully',
            'data': booking.to_dict()
        }), 201

    except IntegrityError:
        db.session.rollback()
        return jsonify({
            'success': False,
            'error': f"Workshop slot '{slot}' on {scheduled_date} reached capacity or this vehicle was already booked."
        }), 409

    except Exception as e:
        db.session.rollback()
        return jsonify({
            'success': False,
            'error': 'Failed to process booking transaction',
            'details': str(e)
        }), 500


@bookings_bp.route('/<int:booking_id>', methods=['GET'])
@jwt_required()
def get_booking(booking_id):
    """Retrieve detailed booking breakdown with ownership verification."""
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({'success': False, 'error': 'Booking not found'}), 404

    authorized, _, _ = check_resource_ownership(booking.user_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to booking'}), 403

    return jsonify({
        'success': True,
        'data': booking.to_dict()
    }), 200


@bookings_bp.route('/<int:booking_id>/cancel', methods=['PATCH'])
@jwt_required()
def cancel_booking(booking_id):
    """Customer or Admin can cancel a pending or confirmed booking with optional reason."""
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({'success': False, 'error': 'Booking not found'}), 404

    authorized, _, _ = check_resource_ownership(booking.user_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to booking'}), 403

    if booking.status in ('in_progress', 'completed'):
        return jsonify({
            'success': False,
            'error': f"Cannot cancel booking with status '{booking.status}'. The service has already started."
        }), 400

    if booking.status == 'cancelled':
        return jsonify({'success': False, 'error': 'Booking is already cancelled.'}), 400

    data = request.get_json(silent=True) or {}
    cancellation_reason = data.get('cancellation_reason', '').strip() or None

    booking.status = 'cancelled'
    booking.cancellation_reason = cancellation_reason
    booking.updated_at = datetime.now(timezone.utc)

    # Dispatch notification to customer
    create_notification(
        user_id=booking.user_id,
        title=f"Booking #{booking.booking_number} Cancelled",
        message=f"Your appointment on {booking.scheduled_date} ({booking.scheduled_slot}) has been cancelled.",
        category='booking',
        link_url=f"/bookings",
        entity_type='booking',
        entity_id=booking.id,
        idempotency_key=f"notif_booking_cancelled_{booking.id}"
    )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Booking #{booking.booking_number} has been cancelled.",
        'data': booking.to_dict()
    }), 200


@bookings_bp.route('/<int:booking_id>/accept', methods=['PATCH'])
@roles_required('staff', 'admin')
def accept_booking(booking_id):
    """Staff or Admin accepts a pending booking, transitioning status to confirmed."""
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({'success': False, 'error': 'Booking not found'}), 404

    if booking.status != 'pending':
        return jsonify({
            'success': False,
            'error': f"Cannot accept booking with status '{booking.status}'. Only pending bookings can be accepted."
        }), 400

    booking.status = 'confirmed'
    booking.updated_at = datetime.now(timezone.utc)

    # Dispatch notification to customer
    create_notification(
        user_id=booking.user_id,
        title=f"Booking Confirmed: #{booking.booking_number}",
        message=f"Your service appointment on {booking.scheduled_date} ({booking.scheduled_slot}) has been confirmed by workshop desk.",
        category='booking',
        link_url=f"/track/{booking.id}",
        entity_type='booking',
        entity_id=booking.id,
        idempotency_key=f"notif_booking_confirmed_{booking.id}"
    )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Booking #{booking.booking_number} accepted and confirmed.",
        'data': booking.to_dict()
    }), 200


@bookings_bp.route('/<int:booking_id>/reject', methods=['PATCH'])
@roles_required('staff', 'admin')
def reject_booking(booking_id):
    """
    Staff or Admin rejects a booking with mandatory reason.
    Releases slot sequence and active vehicle uniqueness key via sync_active_vehicle hook.
    """
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({'success': False, 'error': 'Booking not found'}), 404

    if booking.status not in ('pending', 'confirmed'):
        return jsonify({
            'success': False,
            'error': f"Cannot reject booking with status '{booking.status}'. Only pending or confirmed bookings can be rejected."
        }), 400

    data = request.get_json(silent=True) or {}
    rejection_reason = data.get('rejection_reason', '').strip()
    if not rejection_reason:
        return jsonify({
            'success': False,
            'error': 'Rejection reason is mandatory when rejecting a booking.'
        }), 400

    booking.status = 'rejected'
    booking.rejection_reason = rejection_reason
    booking.updated_at = datetime.now(timezone.utc)

    # Dispatch notification to customer with reason
    create_notification(
        user_id=booking.user_id,
        title=f"Booking Update: #{booking.booking_number} Declined",
        message=f"Your appointment request was declined. Reason: {rejection_reason}",
        category='booking',
        link_url=f"/bookings",
        entity_type='booking',
        entity_id=booking.id,
        idempotency_key=f"notif_booking_rejected_{booking.id}"
    )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Booking #{booking.booking_number} rejected.",
        'data': booking.to_dict()
    }), 200
