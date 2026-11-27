import hashlib
from datetime import datetime, timezone
from functools import wraps
from flask import jsonify
from flask_jwt_extended import verify_jwt_in_request, get_jwt, get_jwt_identity
from ..extensions import db
from ..models.user import User, RevokedToken


def hash_jti(jti: str) -> str:
    """
    Computes a cryptographic SHA-256 hash of a JWT unique identifier (jti).
    Raw JWT tokens and raw JTIs are NEVER stored in the database.
    """
    return hashlib.sha256(jti.encode('utf-8')).hexdigest()


def revoke_token(jti: str, user_id: int = None, expires_at: datetime = None, reason: str = 'logout'):
    """
    Persistently stores the hashed JTI of a revoked token.
    Idempotent: prevents duplicate key errors.
    """
    if not jti:
        return None
    jti_hash = hash_jti(jti)
    existing = RevokedToken.query.filter_by(jti_hash=jti_hash).first()
    if existing:
        return existing

    record = RevokedToken(
        jti_hash=jti_hash,
        user_id=user_id,
        token_type='access',
        reason=reason,
        expires_at=expires_at
    )
    db.session.add(record)
    db.session.commit()
    return record


def revoke_all_user_tokens(user_id: int, reason: str = 'suspended'):
    """
    Immediately invalidates all existing JWT tokens for a specific user
    by updating token_valid_after to the current UTC timestamp.
    """
    user = db.session.get(User, user_id)
    if user:
        user.token_valid_after = datetime.now(timezone.utc)
        db.session.commit()
        return True
    return False


def is_token_revoked(jwt_header, jwt_payload) -> bool:
    """
    Flask-JWT-Extended token_in_blocklist_loader callback.
    Returns True if token is revoked or belongs to an inactive/suspended account.
    """
    try:
        user_id = jwt_payload.get('sub')
        if user_id:
            user = db.session.get(User, int(user_id))
            # 1. Suspended / Deactivated account immediate block
            if not user or not user.is_active:
                return True

            # 2. Invalidate tokens issued prior to password change or explicit session revocation
            iat = jwt_payload.get('iat')
            if iat and user.token_valid_after:
                token_iat = datetime.fromtimestamp(iat, tz=timezone.utc)
                valid_after = user.token_valid_after
                if valid_after.tzinfo is None:
                    valid_after = valid_after.replace(tzinfo=timezone.utc)
                if token_iat < valid_after:
                    return True

        # 3. Explicitly revoked tokens (e.g., logout or manual revocation)
        jti = jwt_payload.get('jti')
        if jti:
            jti_hash = hash_jti(jti)
            revoked = db.session.query(RevokedToken.id).filter_by(jti_hash=jti_hash).first()
            if revoked:
                return True

        return False
    except Exception:
        # Fail closed for security
        return True


def roles_required(*allowed_roles):
    """
    Decorator to enforce role-based access control.
    Returns HTTP 401 if unauthenticated, and HTTP 403 if role is unauthorized.
    """
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            # Verify JWT in request header
            verify_jwt_in_request()
            claims = get_jwt()
            user_role = claims.get('role')

            if not user_role or user_role not in allowed_roles:
                return jsonify({
                    'success': False,
                    'error': 'Access denied: insufficient permissions for this resource',
                    'required_roles': list(allowed_roles),
                    'your_role': user_role
                }), 403

            return fn(*args, **kwargs)
        return wrapper
    return decorator


def check_resource_ownership(resource_owner_id):
    """
    Validates whether the requesting user owns the resource or has administrative/staff privileges.
    Returns (is_authorized, requesting_user).
    """
    verify_jwt_in_request()
    claims = get_jwt()
    current_user_id = int(get_jwt_identity())
    current_role = claims.get('role')

    # Admin and staff can oversee resources based on role workflows
    if current_role in ('admin', 'staff'):
        return True, current_user_id, current_role

    # Customer can strictly access only their own resources
    if current_user_id == resource_owner_id:
        return True, current_user_id, current_role

    return False, current_user_id, current_role
