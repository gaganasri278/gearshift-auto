import re
from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from flask_jwt_extended import (
    create_access_token,
    jwt_required,
    get_jwt_identity,
    get_jwt
)
from ..extensions import db
from ..models.user import User
from ..utils.auth import roles_required, revoke_token

auth_bp = Blueprint('auth', __name__)

EMAIL_REGEX = re.compile(r"^[\w\.\+\-]+@[a-zA-Z0-9\-]+\.[a-zA-Z0-9\-\.]+$")


def validate_registration_payload(data):
    """Validates registration input."""
    errors = []
    if not data:
        return ["Request payload must be valid JSON"]

    email = data.get('email', '').strip()
    password = data.get('password', '')
    full_name = data.get('full_name', '').strip()
    phone = data.get('phone', '').strip()

    if not email or not EMAIL_REGEX.match(email):
        errors.append("A valid email address is required")
    if not password or len(password) < 8:
        errors.append("Password must be at least 8 characters long")
    if not full_name or len(full_name) < 2:
        errors.append("Full name is required (minimum 2 characters)")
    if not phone or len(phone) < 7:
        errors.append("Valid phone number is required")

    return errors


@auth_bp.route('/register', methods=['POST'])
def register():
    """
    Public Customer Registration.
    SECURITY RULE: Public registration ALWAYS assigns role='customer'.
    """
    data = request.get_json(silent=True)
    errors = validate_registration_payload(data)
    if errors:
        return jsonify({'success': False, 'error': 'Validation failed', 'details': errors}), 400

    email = data['email'].strip().lower()

    # Check duplicate email
    if User.query.filter_by(email=email).first():
        return jsonify({'success': False, 'error': 'Email address is already registered'}), 409

    # Create new customer
    user = User(
        email=email,
        full_name=data['full_name'].strip(),
        phone=data['phone'].strip(),
        role='customer', # Strictly enforced: cannot register as staff or admin
        is_active=True
    )
    user.set_password(data['password'])

    db.session.add(user)
    db.session.commit()

    # Generate JWT token
    additional_claims = {
        'role': user.role,
        'email': user.email,
        'full_name': user.full_name
    }
    access_token = create_access_token(identity=str(user.id), additional_claims=additional_claims)

    return jsonify({
        'success': True,
        'message': 'Customer registered successfully',
        'data': {
            'token': access_token,
            'user': user.to_dict()
        }
    }), 201


@auth_bp.route('/login', methods=['POST'])
def login():
    """Authenticates user and returns JWT access token."""
    data = request.get_json(silent=True)
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({'success': False, 'error': 'Email and password are required'}), 400

    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({'success': False, 'error': 'Invalid email or password'}), 401

    if not user.is_active:
        return jsonify({'success': False, 'error': 'Account has been deactivated. Please contact support.'}), 403

    additional_claims = {
        'role': user.role,
        'email': user.email,
        'full_name': user.full_name
    }
    access_token = create_access_token(identity=str(user.id), additional_claims=additional_claims)

    return jsonify({
        'success': True,
        'message': 'Login successful',
        'data': {
            'token': access_token,
            'user': user.to_dict()
        }
    }), 200


@auth_bp.route('/me', methods=['GET'])
@jwt_required()
def get_current_user():
    """Returns profile for currently authenticated user."""
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({'success': False, 'error': 'User not found'}), 404

    return jsonify({
        'success': True,
        'data': user.to_dict()
    }), 200


@auth_bp.route('/profile', methods=['PATCH'])
@jwt_required()
def update_profile():
    """
    Updates permitted profile details (full_name, phone) for the current user.
    Role and email cannot be changed here.
    """
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'success': False, 'error': 'User not found'}), 404

    data = request.get_json(silent=True) or {}
    full_name = data.get('full_name')
    phone = data.get('phone')

    errors = []
    if full_name is not None:
        full_name = str(full_name).strip()
        if len(full_name) < 2:
            errors.append("Full name must be at least 2 characters long.")
        else:
            user.full_name = full_name

    if phone is not None:
        phone = str(phone).strip()
        if len(phone) < 7:
            errors.append("Phone number must be at least 7 digits.")
        else:
            user.phone = phone

    if errors:
        return jsonify({'success': False, 'error': 'Validation failed', 'details': errors}), 400

    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Profile details updated successfully.',
        'data': user.to_dict()
    }), 200


@auth_bp.route('/change-password', methods=['POST'])
@jwt_required()
def change_password():
    """
    Changes current user password with current password verification.
    Enforces minimum length of 6 characters.
    """
    user_id = int(get_jwt_identity())
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'success': False, 'error': 'User not found'}), 404

    data = request.get_json(silent=True) or {}
    current_password = data.get('current_password', '')
    new_password = data.get('new_password', '')

    if not current_password or not new_password:
        return jsonify({'success': False, 'error': 'Both current_password and new_password are required.'}), 400

    if not user.check_password(current_password):
        return jsonify({'success': False, 'error': 'Current password does not match.'}), 400

    if len(new_password) < 8:
        return jsonify({'success': False, 'error': 'New password must be at least 8 characters long.'}), 400

    if current_password == new_password:
        return jsonify({'success': False, 'error': 'New password must be different from current password.'}), 400

    user.set_password(new_password)
    user.token_valid_after = datetime.now(timezone.utc)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Password has been updated successfully.'
    }), 200


@auth_bp.route('/logout', methods=['POST'])
@jwt_required()
def logout():
    """
    Revokes the current JWT token identifier (JTI).
    Stores cryptographic SHA-256 hash in persistent blocklist.
    """
    jwt_data = get_jwt()
    jti = jwt_data.get('jti')
    user_id = int(get_jwt_identity())
    exp = jwt_data.get('exp')
    expires_at = datetime.fromtimestamp(exp, tz=timezone.utc) if exp else None

    if jti:
        revoke_token(jti=jti, user_id=user_id, expires_at=expires_at, reason='logout')

    return jsonify({
        'success': True,
        'message': 'Token successfully revoked. Logged out successfully.'
    }), 200


@auth_bp.route('/staff', methods=['POST'])
@roles_required('admin')
def create_staff():
    """
    Admin-only endpoint to provision Workshop Staff accounts.
    Fulfills Requirement 5: Only administrators can create workshop staff accounts.
    """
    data = request.get_json(silent=True)
    errors = validate_registration_payload(data)
    if errors:
        return jsonify({'success': False, 'error': 'Validation failed', 'details': errors}), 400

    email = data['email'].strip().lower()
    if User.query.filter_by(email=email).first():
        return jsonify({'success': False, 'error': 'Email address is already registered'}), 409

    role = data.get('role', 'staff').lower()
    if role not in ('staff', 'admin'):
        role = 'staff'

    staff_user = User(
        email=email,
        full_name=data['full_name'].strip(),
        phone=data['phone'].strip(),
        role=role,
        is_active=True
    )
    staff_user.set_password(data['password'])

    db.session.add(staff_user)
    db.session.commit()

    return jsonify({
        'success': True,
        'message': f'Workshop {role} account created successfully',
        'data': staff_user.to_dict()
    }), 201
