from datetime import datetime, timezone
from werkzeug.security import generate_password_hash, check_password_hash
from ..extensions import db


class User(db.Model):
    """User entity for Customer, Workshop Staff, and Administrator."""
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    email = db.Column(db.String(191), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(120), nullable=False)
    phone = db.Column(db.String(20), nullable=False)
    role = db.Column(db.String(20), nullable=False, default='customer', index=True) # customer | staff | admin
    is_active = db.Column(db.Boolean, default=True, nullable=False)
    token_valid_after = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    vehicles = db.relationship('Vehicle', back_populates='owner', cascade='all, delete-orphan', lazy='select')
    bookings = db.relationship('Booking', back_populates='customer', foreign_keys='Booking.user_id', lazy='select')
    assigned_job_cards = db.relationship('JobCard', back_populates='mechanic', foreign_keys='JobCard.mechanic_id', lazy='select')
    invoices = db.relationship('Invoice', back_populates='customer', foreign_keys='Invoice.customer_id', lazy='select')
    payments = db.relationship('Payment', back_populates='customer', foreign_keys='Payment.customer_id', lazy='select')
    notifications = db.relationship('Notification', back_populates='user', cascade='all, delete-orphan', order_by='Notification.created_at.desc()', lazy='select')

    VALID_ROLES = ('customer', 'staff', 'admin')

    def set_password(self, password):
        """Hash and store password."""
        self.password_hash = generate_password_hash(password)

    def check_password(self, password):
        """Verify password against stored hash."""
        return check_password_hash(self.password_hash, password)

    def to_dict(self):
        """Serialize user object without sensitive fields."""
        return {
            'id': self.id,
            'email': self.email,
            'full_name': self.full_name,
            'phone': self.phone,
            'role': self.role,
            'is_active': self.is_active,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

    def __repr__(self):
        return f"<User {self.email} ({self.role})>"


class RevokedToken(db.Model):
    """
    Stores cryptographically hashed JWT token identifiers (JTI) that have been revoked.
    Ensures raw JWT tokens or raw JTIs are NEVER stored in the database.
    Indexed for fast O(1) indexed lookups on incoming protected API requests.
    """
    __tablename__ = 'revoked_tokens'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    jti_hash = db.Column(db.String(64), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=True, index=True)
    token_type = db.Column(db.String(10), default='access', nullable=False)
    reason = db.Column(db.String(50), default='logout', nullable=False) # 'logout', 'suspended', 'admin_revocation'
    revoked_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    expires_at = db.Column(db.DateTime(timezone=True), nullable=True)

    user = db.relationship('User', backref=db.backref('revoked_tokens', cascade='all, delete-orphan', lazy='select'))

    def to_dict(self):
        return {
            'id': self.id,
            'jti_hash': self.jti_hash,
            'user_id': self.user_id,
            'token_type': self.token_type,
            'reason': self.reason,
            'revoked_at': self.revoked_at.isoformat() if self.revoked_at else None,
            'expires_at': self.expires_at.isoformat() if self.expires_at else None
        }

    def __repr__(self):
        return f"<RevokedToken {self.jti_hash[:8]}... (user={self.user_id})>"
