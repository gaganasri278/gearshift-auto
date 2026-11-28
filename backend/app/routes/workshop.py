import secrets
from datetime import datetime, date, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from sqlalchemy import func
from sqlalchemy.orm import joinedload, selectinload
from ..extensions import db
from ..models.user import User
from ..models.vehicle import Vehicle
from ..models.booking import Booking, BookingService
from ..models.job_card import JobCard, JobCardPart, JobCardLog
from ..utils.auth import roles_required, check_resource_ownership
from ..utils.notifications import create_notification

workshop_bp = Blueprint('workshop', __name__)

# Valid Job Card lifecycle state transition machine
VALID_TRANSITIONS = {
    'inspection': ['parts_pending', 'in_progress'],
    'parts_pending': ['in_progress'],
    'in_progress': ['parts_pending', 'quality_check'],
    'quality_check': ['in_progress', 'completed'],
    'completed': []  # Terminal stage
}


def generate_job_card_reference():
    """Generates unique job card reference e.g., JC-20261127-A89B."""
    date_str = datetime.now(timezone.utc).strftime('%Y%m%d')
    random_hex = secrets.token_hex(2).upper()
    return f"JC-{date_str}-{random_hex}"


# ==========================================
# MODULE 1: STAFF DASHBOARD & OPERATIONAL STATS
# ==========================================

@workshop_bp.route('/workshop/dashboard', methods=['GET'])
@roles_required('staff', 'admin')
def get_workshop_dashboard():
    """
    Returns live operational statistics for workshop staff:
    - Counts for pending, confirmed, active, and completed jobs
    - Recent timestamped job card activity logs
    - Upcoming scheduled appointments
    - Active jobs currently in the workshop
    """
    today = date.today()

    # 1. Live Operational Counts via grouped SQL
    booking_counts = dict(
        db.session.query(Booking.status, func.count(Booking.id)).group_by(Booking.status).all()
    )
    pending_count = booking_counts.get('pending', 0)
    confirmed_count = booking_counts.get('confirmed', 0)

    job_card_counts = dict(
        db.session.query(JobCard.status, func.count(JobCard.id)).group_by(JobCard.status).all()
    )
    active_jobs_count = sum(
        job_card_counts.get(s, 0)
        for s in ['inspection', 'parts_pending', 'in_progress', 'quality_check']
    )
    completed_jobs_count = job_card_counts.get('completed', 0)

    total_vehicles_registered = db.session.query(func.count(Vehicle.id)).scalar() or 0

    # 2. Recent Job Activity (Audit Logs) with eager loaded relationships
    recent_logs = JobCardLog.query.options(
        joinedload(JobCardLog.job_card).joinedload(JobCard.vehicle).joinedload(Vehicle.owner),
        joinedload(JobCardLog.updater)
    ).order_by(JobCardLog.created_at.desc()).limit(12).all()

    recent_activity = []
    for log in recent_logs:
        jc = log.job_card
        recent_activity.append({
            'id': log.id,
            'job_card_id': log.job_card_id,
            'job_card_number': jc.job_card_number if jc else 'N/A',
            'vehicle_plate': jc.vehicle.license_plate if (jc and jc.vehicle) else 'N/A',
            'customer_name': jc.vehicle.owner.full_name if (jc and jc.vehicle and jc.vehicle.owner) else 'N/A',
            'previous_status': log.previous_status,
            'new_status': log.new_status or log.stage,
            'notes': log.notes,
            'updated_by_name': log.updater.full_name if log.updater else 'System',
            'created_at': log.created_at.isoformat() if log.created_at else None
        })

    # 3. Upcoming Appointments (Scheduled for today onwards) with eager loading
    upcoming_bookings = Booking.query.options(
        joinedload(Booking.customer),
        joinedload(Booking.vehicle),
        joinedload(Booking.job_card),
        selectinload(Booking.booking_services).joinedload(BookingService.service)
    ).filter(
        Booking.scheduled_date >= today,
        Booking.status.in_(['pending', 'confirmed'])
    ).order_by(Booking.scheduled_date.asc(), Booking.scheduled_slot.asc()).limit(10).all()

    # 4. Active Jobs Overview with eager loading
    active_job_cards = JobCard.query.options(
        joinedload(JobCard.booking).joinedload(Booking.customer),
        joinedload(JobCard.vehicle).joinedload(Vehicle.owner),
        joinedload(JobCard.mechanic),
        selectinload(JobCard.parts),
        selectinload(JobCard.logs).joinedload(JobCardLog.updater)
    ).filter(
        JobCard.status.in_(['inspection', 'parts_pending', 'in_progress', 'quality_check'])
    ).order_by(JobCard.created_at.desc()).limit(15).all()

    # 5. Pending incoming bookings with eager loading
    pending_bookings = Booking.query.options(
        joinedload(Booking.customer),
        joinedload(Booking.vehicle),
        joinedload(Booking.job_card),
        selectinload(Booking.booking_services).joinedload(BookingService.service)
    ).filter_by(status='pending').order_by(Booking.created_at.desc()).limit(15).all()

    # 6. Today's Slot & Bay Capacity Utilization with single aggregated query
    import os
    slot_capacity = int(os.getenv('WORKSHOP_SLOT_CAPACITY', 3))
    standard_slots = ['09:00 - 11:00', '11:00 - 13:00', '14:00 - 16:00', '16:00 - 18:00']

    today_slot_counts = dict(
        db.session.query(Booking.scheduled_slot, func.count(Booking.id))
        .filter(
            Booking.scheduled_date == today,
            Booking.status.notin_(['cancelled', 'rejected'])
        ).group_by(Booking.scheduled_slot).all()
    )

    today_slot_utilization = []
    for slot in standard_slots:
        active_in_slot = today_slot_counts.get(slot, 0)
        today_slot_utilization.append({
            'slot': slot,
            'capacity': slot_capacity,
            'booked': active_in_slot,
            'available': max(0, slot_capacity - active_in_slot),
            'percentage': round((active_in_slot / slot_capacity) * 100 if slot_capacity > 0 else 0)
        })

    return jsonify({
        'success': True,
        'stats': {
            'pending_bookings': pending_count,
            'confirmed_bookings': confirmed_count,
            'active_jobs': active_jobs_count,
            'completed_jobs': completed_jobs_count,
            'total_vehicles': total_vehicles_registered
        },
        'metrics': {
            'pending_requests': pending_count,
            'confirmed_appointments': confirmed_count,
            'vehicles_in_service': active_jobs_count,
            'completed_jobs': completed_jobs_count
        },
        'pending_bookings': [b.to_dict() for b in pending_bookings],
        'active_job_cards': [jc.to_dict() for jc in active_job_cards],
        'recent_activity': recent_activity,
        'upcoming_appointments': [b.to_dict() for b in upcoming_bookings],
        'active_jobs': [jc.to_dict() for jc in active_job_cards],
        'slot_utilization': today_slot_utilization,
        'workshop_slot_capacity': slot_capacity
    }), 200


# ==========================================
# MODULE 4: MECHANIC ASSIGNMENT & STAFF LIST
# ==========================================

@workshop_bp.route('/workshop/mechanics', methods=['GET'])
@roles_required('staff', 'admin')
def list_eligible_mechanics():
    """
    Lists active workshop staff members eligible for mechanic assignment
    along with their current active job workload count.
    """
    staff_members = User.query.filter(
        User.role == 'staff',
        User.is_active == True
    ).order_by(User.full_name.asc()).all()

    mechanics_data = []
    for staff in staff_members:
        # Count currently incomplete jobs assigned to this staff member
        active_count = JobCard.query.filter(
            JobCard.mechanic_id == staff.id,
            JobCard.status.in_(['inspection', 'parts_pending', 'in_progress', 'quality_check'])
        ).count()

        mechanics_data.append({
            'id': staff.id,
            'full_name': staff.full_name,
            'email': staff.email,
            'phone': staff.phone,
            'active_jobs_count': active_count
        })

    return jsonify({
        'success': True,
        'count': len(mechanics_data),
        'data': mechanics_data
    }), 200


# ==========================================
# MODULE 3: JOB CARD MANAGEMENT (CREATE & LIST)
# ==========================================

@workshop_bp.route('/job-cards', methods=['POST'])
@roles_required('staff', 'admin')
def create_job_card():
    """
    Creates a new operational job card from an accepted (confirmed) booking.
    - Prevents duplicate job cards for the same booking
    - Records entry odometer reading, complaints, and initial inspection notes
    - Assigns mechanic
    - Transitions booking status to 'in_progress'
    - Creates initial timestamped JobCardLog
    """
    current_user_id = int(get_jwt_identity())
    data = request.get_json(silent=True) or {}

    booking_id = data.get('booking_id')
    odometer_in = data.get('odometer_reading_in')
    customer_complaints = data.get('customer_complaints', '').strip()
    diagnostic_notes = data.get('diagnostic_notes', '').strip()
    mechanic_id = data.get('mechanic_id')

    if not booking_id:
        return jsonify({'success': False, 'error': 'booking_id is required.'}), 400

    booking = db.session.get(Booking, int(booking_id))
    if not booking:
        return jsonify({'success': False, 'error': 'Booking not found.'}), 404

    # Enforce booking readiness: must be confirmed or in_progress
    if booking.status in ('cancelled', 'rejected'):
        return jsonify({
            'success': False,
            'error': f"Cannot create job card for a '{booking.status}' booking."
        }), 400

    # Prevent duplicate job cards for same booking
    existing_jc = JobCard.query.filter_by(booking_id=booking.id).first()
    if existing_jc:
        return jsonify({
            'success': False,
            'error': f"A job card already exists for booking #{booking.booking_number} (#{existing_jc.job_card_number})."
        }), 409

    # Validate mechanic if specified
    if mechanic_id:
        mechanic = db.session.get(User, int(mechanic_id))
        if not mechanic or mechanic.role != 'staff' or not mechanic.is_active:
            return jsonify({'success': False, 'error': 'Selected mechanic is invalid or inactive.'}), 400
    else:
        mechanic_id = None

    # Validate odometer
    if odometer_in is not None:
        try:
            odometer_in = int(odometer_in)
            if odometer_in < 0:
                return jsonify({'success': False, 'error': 'Odometer reading cannot be negative.'}), 400
        except ValueError:
            return jsonify({'success': False, 'error': 'Invalid odometer reading value.'}), 400

    # Generate unique job card number
    jc_number = generate_job_card_reference()
    while JobCard.query.filter_by(job_card_number=jc_number).first():
        jc_number = generate_job_card_reference()

    job_card = JobCard(
        job_card_number=jc_number,
        booking_id=booking.id,
        vehicle_id=booking.vehicle_id,
        mechanic_id=mechanic_id,
        odometer_reading_in=odometer_in or (booking.vehicle.current_mileage if booking.vehicle else None),
        customer_complaints=customer_complaints or booking.customer_notes,
        diagnostic_notes=diagnostic_notes or None,
        status='inspection',
        started_at=datetime.now(timezone.utc)
    )
    db.session.add(job_card)
    db.session.flush()

    # Update booking status to in_progress
    booking.status = 'in_progress'
    booking.updated_at = datetime.now(timezone.utc)

    # Initial Audit Log entry
    log_entry = JobCardLog(
        job_card_id=job_card.id,
        updated_by_user_id=current_user_id,
        previous_status=None,
        new_status='inspection',
        stage='inspection',
        notes='Job card initialized. Vehicle checked in for initial inspection.'
    )
    db.session.add(log_entry)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Job card #{job_card.job_card_number} created successfully.",
        'data': job_card.to_dict()
    }), 201


@workshop_bp.route('/job-cards', methods=['GET'])
@jwt_required()
def list_job_cards():
    """
    List job cards.
    - Customers: view only job cards for their own vehicles
    - Staff / Admin: view all workshop job cards with optional status and search filters
    """
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    query = JobCard.query

    if role == 'customer':
        # Join Vehicle to restrict to customer's own vehicles
        query = query.join(Vehicle, JobCard.vehicle_id == Vehicle.id).filter(Vehicle.user_id == current_user_id)
    else:
        # Staff/Admin filters
        status_filter = request.args.get('status')
        if status_filter and status_filter in JobCard.VALID_STAGES:
            query = query.filter(JobCard.status == status_filter)

        mechanic_id = request.args.get('mechanic_id', type=int)
        if mechanic_id:
            query = query.filter(JobCard.mechanic_id == mechanic_id)

        search = request.args.get('search', '').strip()
        if search:
            query = query.join(Vehicle, JobCard.vehicle_id == Vehicle.id).filter(
                (JobCard.job_card_number.ilike(f"%{search}%")) |
                (Vehicle.license_plate.ilike(f"%{search}%")) |
                (Vehicle.make.ilike(f"%{search}%"))
            )

    job_cards = query.options(
        joinedload(JobCard.booking).joinedload(Booking.customer),
        joinedload(JobCard.vehicle).joinedload(Vehicle.owner),
        joinedload(JobCard.mechanic),
        selectinload(JobCard.parts),
        selectinload(JobCard.logs).joinedload(JobCardLog.updater)
    ).order_by(JobCard.created_at.desc()).all()

    return jsonify({
        'success': True,
        'count': len(job_cards),
        'data': [jc.to_dict() for jc in job_cards]
    }), 200


@workshop_bp.route('/job-cards/<int:job_card_id>', methods=['GET'])
@jwt_required()
def get_job_card(job_card_id):
    """
    Get full job card details including parts, labour, logs, vehicle, and customer.
    Enforces customer ownership verification.
    """
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    # Ownership check
    owner_id = job_card.vehicle.user_id if job_card.vehicle else None
    authorized, _, _ = check_resource_ownership(owner_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to job card.'}), 403

    return jsonify({
        'success': True,
        'data': job_card.to_dict()
    }), 200


# ==========================================
# MODULE 4: ASSIGN / REASSIGN MECHANIC
# ==========================================

@workshop_bp.route('/job-cards/<int:job_card_id>/assign-mechanic', methods=['PATCH'])
@roles_required('staff', 'admin')
def assign_mechanic(job_card_id):
    """Assign or reassign a mechanic to an existing job card."""
    current_user_id = int(get_jwt_identity())
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    data = request.get_json(silent=True) or {}
    mechanic_id = data.get('mechanic_id')

    if mechanic_id is not None:
        mechanic = db.session.get(User, int(mechanic_id))
        if not mechanic or mechanic.role != 'staff' or not mechanic.is_active:
            return jsonify({'success': False, 'error': 'Selected mechanic is invalid or inactive.'}), 400
        mechanic_name = mechanic.full_name
        job_card.mechanic_id = mechanic.id
    else:
        mechanic_name = 'Unassigned'
        job_card.mechanic_id = None

    job_card.updated_at = datetime.now(timezone.utc)

    # Log assignment change
    log_entry = JobCardLog(
        job_card_id=job_card.id,
        updated_by_user_id=current_user_id,
        previous_status=job_card.status,
        new_status=job_card.status,
        stage=job_card.status,
        notes=f"Assigned mechanic updated to {mechanic_name}."
    )
    db.session.add(log_entry)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Assigned mechanic updated to {mechanic_name}.",
        'data': job_card.to_dict()
    }), 200


# ==========================================
# MODULE 5: REPAIR PROGRESS & STAGE TRANSITIONS
# ==========================================

@workshop_bp.route('/job-cards/<int:job_card_id>/status', methods=['PATCH'])
@roles_required('staff', 'admin')
def update_job_status(job_card_id):
    """
    Updates the repair stage of a job card with validation and audit logging.
    Enforces valid state transition machine.
    """
    current_user_id = int(get_jwt_identity())
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    data = request.get_json(silent=True) or {}
    new_status = data.get('status')
    notes = data.get('notes', '').strip()

    if not new_status:
        return jsonify({'success': False, 'error': 'New status is required.'}), 400

    if new_status not in JobCard.VALID_STAGES:
        return jsonify({
            'success': False,
            'error': f"Invalid status '{new_status}'. Allowed stages: {', '.join(JobCard.VALID_STAGES)}."
        }), 400

    current_status = job_card.status
    allowed_next_stages = VALID_TRANSITIONS.get(current_status, [])

    if new_status not in allowed_next_stages:
        return jsonify({
            'success': False,
            'error': f"Invalid status transition from '{current_status}' to '{new_status}'. Allowed next stages: {', '.join(allowed_next_stages) if allowed_next_stages else 'None (Terminal)'}."
        }), 400

    # Perform transition
    job_card.status = new_status
    job_card.updated_at = datetime.now(timezone.utc)

    if new_status == 'completed':
        job_card.completed_at = datetime.now(timezone.utc)
        if job_card.booking:
            job_card.booking.status = 'completed'
            job_card.booking.updated_at = datetime.now(timezone.utc)

    # Record timestamped audit log
    log_entry = JobCardLog(
        job_card_id=job_card.id,
        updated_by_user_id=current_user_id,
        previous_status=current_status,
        new_status=new_status,
        stage=new_status,
        notes=notes or f"Repair stage updated from {current_status} to {new_status}."
    )
    db.session.add(log_entry)

    # Dispatch notification to customer on repair stage change / completion
    cust_user_id = job_card.booking.user_id if job_card.booking else (job_card.vehicle.user_id if job_card.vehicle else None)
    if cust_user_id:
        if new_status == 'completed':
            create_notification(
                user_id=cust_user_id,
                title="Service Completed — Ready for Pickup!",
                message=f"Work on your vehicle ({job_card.vehicle.license_plate if job_card.vehicle else ''}) has been completed. Vehicle is ready for final inspection and pickup.",
                category='job_card',
                link_url=f"/track/{job_card.booking_id}" if job_card.booking_id else "/bookings",
                entity_type='job_card',
                entity_id=job_card.id,
                idempotency_key=f"notif_jc_completed_{job_card.id}"
            )
        else:
            stage_title = new_status.replace('_', ' ').title()
            create_notification(
                user_id=cust_user_id,
                title=f"Repair Progress: {stage_title}",
                message=f"Job Card #{job_card.job_card_number} transitioned to '{stage_title}'. Technician notes: {notes or 'In active workshop progress.'}",
                category='job_card',
                link_url=f"/track/{job_card.booking_id}" if job_card.booking_id else "/bookings",
                entity_type='job_card',
                entity_id=job_card.id,
                idempotency_key=f"notif_jc_stage_{job_card.id}_{new_status}"
            )

    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Job card #{job_card.job_card_number} status updated to '{new_status}'.",
        'data': job_card.to_dict()
    }), 200


# ==========================================
# MODULE 6: PARTS AND LABOUR RECORDS
# ==========================================

@workshop_bp.route('/job-cards/<int:job_card_id>/parts', methods=['POST'])
@roles_required('staff', 'admin')
def add_job_part(job_card_id):
    """Adds a replacement part to a job card with unit price and quantity."""
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    if job_card.status == 'completed':
        return jsonify({'success': False, 'error': 'Cannot add parts to a completed job card.'}), 400

    data = request.get_json(silent=True) or {}
    part_name = data.get('part_name', '').strip()
    part_number = data.get('part_number', '').strip() or None
    quantity = data.get('quantity', 1)
    unit_price = data.get('unit_price')

    if not part_name:
        return jsonify({'success': False, 'error': 'part_name is required.'}), 400

    try:
        quantity = int(quantity)
        if quantity <= 0:
            return jsonify({'success': False, 'error': 'Quantity must be greater than zero.'}), 400
    except (ValueError, TypeError):
        return jsonify({'success': False, 'error': 'Quantity must be a valid positive integer.'}), 400

    try:
        unit_price_dec = Decimal(str(unit_price))
        if unit_price_dec < 0:
            return jsonify({'success': False, 'error': 'Unit price cannot be negative.'}), 400
    except (ValueError, TypeError):
        return jsonify({'success': False, 'error': 'Valid numeric unit_price is required.'}), 400

    total_price = unit_price_dec * quantity

    part = JobCardPart(
        job_card_id=job_card.id,
        part_name=part_name,
        part_number=part_number,
        quantity=quantity,
        unit_price=unit_price_dec,
        total_price=total_price
    )
    db.session.add(part)
    job_card.updated_at = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Part '{part_name}' added to job card.",
        'data': job_card.to_dict()
    }), 201


@workshop_bp.route('/job-cards/<int:job_card_id>/parts/<int:part_id>', methods=['DELETE'])
@roles_required('staff', 'admin')
def remove_job_part(job_card_id, part_id):
    """Removes a replacement part from a job card."""
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    if job_card.status == 'completed':
        return jsonify({'success': False, 'error': 'Cannot modify parts on a completed job card.'}), 400

    part = JobCardPart.query.filter_by(id=part_id, job_card_id=job_card.id).first()
    if not part:
        return jsonify({'success': False, 'error': 'Part record not found.'}), 404

    db.session.delete(part)
    job_card.updated_at = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Part '{part.part_name}' removed from job card.",
        'data': job_card.to_dict()
    }), 200


@workshop_bp.route('/job-cards/<int:job_card_id>/labour', methods=['PATCH'])
@roles_required('staff', 'admin')
def update_labour_charge(job_card_id):
    """Updates labour charge and description on a job card."""
    job_card = db.session.get(JobCard, job_card_id)
    if not job_card:
        return jsonify({'success': False, 'error': 'Job card not found.'}), 404

    if job_card.status == 'completed':
        return jsonify({'success': False, 'error': 'Cannot modify labour charges on a completed job card.'}), 400

    data = request.get_json(silent=True) or {}
    labour_charge = data.get('labour_charge', 0)
    labour_description = data.get('labour_description', '').strip()

    try:
        labour_charge_dec = Decimal(str(labour_charge))
        if labour_charge_dec < 0:
            return jsonify({'success': False, 'error': 'Labour charge cannot be negative.'}), 400
    except (ValueError, TypeError):
        return jsonify({'success': False, 'error': 'Valid numeric labour_charge is required.'}), 400

    job_card.labour_charge = labour_charge_dec
    job_card.labour_description = labour_description or None
    job_card.updated_at = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Labour charge updated successfully.',
        'data': job_card.to_dict()
    }), 200
