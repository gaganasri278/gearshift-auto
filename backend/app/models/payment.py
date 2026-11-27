from datetime import datetime, timezone
from ..extensions import db


class Payment(db.Model):
    """Financial transaction record associated with an invoice."""
    __tablename__ = 'payments'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    payment_reference = db.Column(db.String(50), unique=True, nullable=False, index=True)
    invoice_id = db.Column(db.Integer, db.ForeignKey('invoices.id', ondelete='RESTRICT'), nullable=False, index=True)
    customer_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False, index=True)
    amount = db.Column(db.Numeric(10, 2), nullable=False)
    currency = db.Column(db.String(10), default='INR', nullable=False)
    payment_method = db.Column(db.String(30), nullable=False) # upi | card | netbanking | cash | gateway
    payment_status = db.Column(db.String(20), default='pending', nullable=False, index=True) # pending | successful | failed | cancelled | refunded
    gateway_order_id = db.Column(db.String(100), nullable=True, index=True)
    gateway_payment_id = db.Column(db.String(100), nullable=True, index=True)
    gateway_signature = db.Column(db.String(255), nullable=True)
    transaction_notes = db.Column(db.Text, nullable=True)
    created_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    invoice = db.relationship('Invoice', back_populates='payments')
    customer = db.relationship('User', back_populates='payments', foreign_keys=[customer_id])
    recorded_by = db.relationship('User', foreign_keys=[created_by_user_id])

    VALID_PAYMENT_METHODS = ('upi', 'card', 'netbanking', 'cash', 'gateway')
    VALID_STATUSES = ('pending', 'successful', 'failed', 'cancelled', 'refunded')

    def to_dict(self):
        return {
            'id': self.id,
            'payment_reference': self.payment_reference,
            'invoice_id': self.invoice_id,
            'invoice_number': self.invoice.invoice_number if self.invoice else None,
            'customer_id': self.customer_id,
            'customer_name': self.customer.full_name if self.customer else None,
            'amount': float(self.amount),
            'currency': self.currency,
            'payment_method': self.payment_method,
            'payment_status': self.payment_status,
            'gateway_order_id': self.gateway_order_id,
            'gateway_payment_id': self.gateway_payment_id,
            'transaction_notes': self.transaction_notes,
            'created_by_user_id': self.created_by_user_id,
            'recorded_by_name': self.recorded_by.full_name if self.recorded_by else None,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }
