import re
from datetime import datetime, timezone
from decimal import Decimal
from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity, get_jwt
from ..extensions import db
from ..models.vehicle import Vehicle
from ..models.booking import Booking
from ..models.job_card import JobCard
from ..utils.auth import check_resource_ownership

vehicles_bp = Blueprint('vehicles', __name__)

LICENSE_PLATE_REGEX = re.compile(r"^[A-Z0-9\-\s]{2,20}$", re.IGNORECASE)


def validate_vehicle_payload(data):
    """Validates vehicle input data."""
    errors = []
    if not data:
        return ["Request payload must be valid JSON"]

    plate = (data.get('license_plate') or '').strip()
    make = (data.get('make') or '').strip()
    model = (data.get('model') or '').strip()
    year = data.get('year')
    current_mileage = data.get('current_mileage', 0)
    fuel_type = (data.get('fuel_type') or 'petrol').strip().lower()

    if not plate or not LICENSE_PLATE_REGEX.match(plate):
        errors.append("Valid registration / license plate number is required (2-20 alphanumeric characters)")

    if not make or len(make) < 2:
        errors.append("Vehicle make is required (e.g., Toyota, Honda)")

    if not model or len(model) < 1:
        errors.append("Vehicle model is required (e.g., Camry, Civic)")

    current_year = datetime.now().year
    try:
        year_int = int(year)
        if year_int < 1900 or year_int > (current_year + 1):
            errors.append(f"Manufacturing year must be between 1900 and {current_year + 1}")
    except (ValueError, TypeError):
        errors.append("Valid manufacturing year is required")

    try:
        mileage_int = int(current_mileage)
        if mileage_int < 0:
            errors.append("Current mileage cannot be negative")
    except (ValueError, TypeError):
        errors.append("Current mileage must be a valid integer")

    if fuel_type not in Vehicle.VALID_FUEL_TYPES:
        errors.append(f"Fuel type must be one of: {', '.join(Vehicle.VALID_FUEL_TYPES)}")

    return errors


@vehicles_bp.route('', methods=['GET'])
@jwt_required()
def list_vehicles():
    """List vehicles. Customers see own vehicles; Staff/Admin can see all."""
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    if role in ('admin', 'staff'):
        user_filter = request.args.get('user_id', type=int)
        if user_filter:
            vehicles = Vehicle.query.filter_by(user_id=user_filter).order_by(Vehicle.created_at.desc()).all()
        else:
            vehicles = Vehicle.query.order_by(Vehicle.created_at.desc()).all()
    else:
        vehicles = Vehicle.query.filter_by(user_id=current_user_id).order_by(Vehicle.created_at.desc()).all()

    return jsonify({
        'success': True,
        'count': len(vehicles),
        'data': [v.to_dict() for v in vehicles]
    }), 200


@vehicles_bp.route('', methods=['POST'])
@jwt_required()
def create_vehicle():
    """Register a new vehicle for the authenticated customer."""
    current_user_id = int(get_jwt_identity())
    claims = get_jwt()
    role = claims.get('role')

    data = request.get_json(silent=True)
    errors = validate_vehicle_payload(data)
    if errors:
        return jsonify({'success': False, 'error': 'Validation failed', 'details': errors}), 400

    plate = data['license_plate'].strip().upper()

    # Check license plate uniqueness
    if Vehicle.query.filter_by(license_plate=plate).first():
        return jsonify({
            'success': False,
            'error': f"A vehicle with license plate '{plate}' is already registered."
        }), 409

    # Determine owner: customers own their vehicle; admin can optionally assign user_id
    owner_id = current_user_id
    if role == 'admin' and data.get('user_id'):
        owner_id = int(data['user_id'])

    vehicle = Vehicle(
        user_id=owner_id,
        license_plate=plate,
        make=data['make'].strip(),
        model=data['model'].strip(),
        year=int(data['year']),
        vin=(data.get('vin') or '').strip() or None,
        current_mileage=int(data.get('current_mileage', 0)),
        fuel_type=data.get('fuel_type', 'petrol').strip().lower()
    )

    db.session.add(vehicle)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Vehicle registered successfully',
        'data': vehicle.to_dict()
    }), 201


@vehicles_bp.route('/<int:vehicle_id>', methods=['GET'])
@jwt_required()
def get_vehicle(vehicle_id):
    """Retrieve details of a specific vehicle enforcing ownership."""
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({'success': False, 'error': 'Vehicle not found'}), 404

    authorized, _, _ = check_resource_ownership(vehicle.user_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to vehicle'}), 403

    return jsonify({
        'success': True,
        'data': vehicle.to_dict()
    }), 200


@vehicles_bp.route('/<int:vehicle_id>', methods=['PUT'])
@jwt_required()
def update_vehicle(vehicle_id):
    """Update details of a registered vehicle enforcing ownership."""
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({'success': False, 'error': 'Vehicle not found'}), 404

    authorized, _, _ = check_resource_ownership(vehicle.user_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to vehicle'}), 403

    data = request.get_json(silent=True)
    errors = validate_vehicle_payload(data)
    if errors:
        return jsonify({'success': False, 'error': 'Validation failed', 'details': errors}), 400

    new_plate = data['license_plate'].strip().upper()
    if new_plate != vehicle.license_plate:
        existing = Vehicle.query.filter_by(license_plate=new_plate).first()
        if existing and existing.id != vehicle.id:
            return jsonify({
                'success': False,
                'error': f"License plate '{new_plate}' is already used by another vehicle."
            }), 409
        vehicle.license_plate = new_plate

    vehicle.make = data['make'].strip()
    vehicle.model = data['model'].strip()
    vehicle.year = int(data['year'])
    vehicle.vin = (data.get('vin') or '').strip() or None
    
    # Enforce odometer validation: mileage cannot be decreased
    claims = get_jwt()
    role = claims.get('role')
    new_mileage = int(data.get('current_mileage', vehicle.current_mileage))
    if role != 'admin' and new_mileage < vehicle.current_mileage:
        return jsonify({
            'success': False,
            'error': f"Odometer reading cannot be decreased below previously recorded mileage ({vehicle.current_mileage:,} km)."
        }), 400

    vehicle.current_mileage = new_mileage
    vehicle.fuel_type = data.get('fuel_type', vehicle.fuel_type).strip().lower()

    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Vehicle updated successfully',
        'data': vehicle.to_dict()
    }), 200


@vehicles_bp.route('/<int:vehicle_id>', methods=['DELETE'])
@jwt_required()
def delete_vehicle(vehicle_id):
    """
    Deletes a vehicle only when it has no active dependent records.
    Active bookings: ('pending', 'confirmed', 'in_progress')
    Active job cards: status != 'completed'
    """
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({'success': False, 'error': 'Vehicle not found'}), 404

    authorized, _, _ = check_resource_ownership(vehicle.user_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to vehicle'}), 403

    # Check for active bookings
    active_booking = Booking.query.filter(
        Booking.vehicle_id == vehicle.id,
        Booking.status.in_(['pending', 'confirmed', 'in_progress'])
    ).first()

    if active_booking:
        return jsonify({
            'success': False,
            'error': f"Cannot delete vehicle with active booking (#{active_booking.booking_number}, status: {active_booking.status}). Cancel or complete the booking first."
        }), 409

    # Check for active job cards
    active_job = JobCard.query.filter(
        JobCard.vehicle_id == vehicle.id,
        JobCard.status != 'completed'
    ).first()

    if active_job:
        return jsonify({
            'success': False,
            'error': f"Cannot delete vehicle with active job card (#{active_job.job_card_number}, stage: {active_job.status})."
        }), 409

    db.session.delete(vehicle)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f"Vehicle {vehicle.license_plate} deleted successfully."
    }), 200


@vehicles_bp.route('/<int:vehicle_id>/service-history', methods=['GET'])
@jwt_required()
def get_vehicle_service_history(vehicle_id):
    """
    Returns the comprehensive completed maintenance history for a vehicle.
    Accessible to vehicle owner (customer) and workshop staff/admin.
    Includes completed bookings, completed job cards, parts used, labour, and invoice/payment status.
    """
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({'success': False, 'error': 'Vehicle not found'}), 404

    authorized, _, _ = check_resource_ownership(vehicle.user_id)
    if not authorized:
        return jsonify({'success': False, 'error': 'Access denied: unauthorized access to vehicle'}), 403

    # Query completed job cards for this vehicle
    completed_jobs = JobCard.query.filter_by(
        vehicle_id=vehicle.id,
        status='completed'
    ).order_by(JobCard.created_at.desc()).all()

    history = []
    total_spent = Decimal('0.00')

    for jc in completed_jobs:
        booking = jc.booking
        invoice = jc.invoice

        # Compile parts
        parts_list = []
        for p in jc.parts:
            parts_list.append({
                'part_name': p.part_name,
                'part_number': p.part_number,
                'quantity': p.quantity,
                'unit_price': float(p.unit_price),
                'total_price': float(p.total_price)
            })

        # Compile booked services
        services_list = []
        if booking:
            for bs in booking.booking_services:
                services_list.append({
                    'name': bs.service.name if bs.service else 'Service',
                    'price': float(bs.price_at_booking)
                })

        invoice_data = None
        if invoice:
            total_spent += Decimal(str(invoice.total_amount))
            invoice_data = {
                'id': invoice.id,
                'invoice_number': invoice.invoice_number,
                'total_amount': float(invoice.total_amount),
                'payment_status': invoice.payment_status,
                'payment_method': invoice.payment_method,
                'paid_at': invoice.paid_at.isoformat() if invoice.paid_at else None
            }

        service_date = booking.scheduled_date.isoformat() if (booking and booking.scheduled_date) else (jc.created_at.strftime('%Y-%m-%d') if jc.created_at else None)

        history.append({
            'job_card_id': jc.id,
            'job_card_number': jc.job_card_number,
            'booking_id': booking.id if booking else None,
            'booking_number': booking.booking_number if booking else None,
            'service_date': service_date,
            'odometer_reading': jc.odometer_reading_in,
            'mechanic_name': jc.mechanic.full_name if jc.mechanic else 'Assigned Tech',
            'services': services_list,
            'parts': parts_list,
            'labour_charge': float(jc.labour_charge or 0.0),
            'labour_description': jc.labour_description,
            'invoice': invoice_data,
            'completed_at': jc.updated_at.isoformat() if jc.updated_at else None
        })

    return jsonify({
        'success': True,
        'data': {
            'vehicle': vehicle.to_dict(),
            'total_services_completed': len(history),
            'total_expenditure': float(total_spent),
            'history': history
        }
    }), 200
