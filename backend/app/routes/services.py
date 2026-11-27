from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required
from ..extensions import db
from ..models.service import ServiceCategory, Service
from ..utils.auth import roles_required

services_bp = Blueprint('services', __name__)


@services_bp.route('/categories', methods=['GET'])
def list_categories():
    """Retrieve all active service categories."""
    categories = ServiceCategory.query.filter_by(is_active=True).order_by(ServiceCategory.name.asc()).all()
    return jsonify({
        'success': True,
        'count': len(categories),
        'data': [c.to_dict() for c in categories]
    }), 200


@services_bp.route('', methods=['GET'])
def list_services():
    """
    Retrieve active services with descriptions, estimated duration and base pricing.
    Optional query param: ?category_id=<id>
    """
    category_id = request.args.get('category_id', type=int)
    query = Service.query.filter_by(is_active=True)

    if category_id:
        query = query.filter_by(category_id=category_id)

    services = query.order_by(Service.name.asc()).all()

    return jsonify({
        'success': True,
        'count': len(services),
        'data': [s.to_dict() for s in services]
    }), 200


@services_bp.route('', methods=['POST'])
@roles_required('admin')
def create_service():
    """Admin-only: Create a new service in the catalog."""
    data = request.get_json(silent=True)
    if not data or not data.get('name') or not data.get('category_id') or data.get('base_price') is None:
        return jsonify({'success': False, 'error': 'Name, category_id, and base_price are required.'}), 400

    service = Service(
        category_id=int(data['category_id']),
        name=data['name'].strip(),
        description=data.get('description', '').strip() or None,
        base_price=float(data['base_price']),
        estimated_hours=float(data.get('estimated_hours', 1.0)),
        is_active=data.get('is_active', True)
    )
    db.session.add(service)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Service added to catalog',
        'data': service.to_dict()
    }), 201


@services_bp.route('/<int:service_id>', methods=['PUT'])
@roles_required('admin')
def update_service(service_id):
    """Admin-only: Update service details or pricing."""
    service = db.session.get(Service, service_id)
    if not service:
        return jsonify({'success': False, 'error': 'Service not found'}), 404

    data = request.get_json(silent=True)
    if not data:
        return jsonify({'success': False, 'error': 'No update payload provided'}), 400

    if 'name' in data:
        service.name = data['name'].strip()
    if 'description' in data:
        service.description = data['description']
    if 'base_price' in data:
        service.base_price = float(data['base_price'])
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
