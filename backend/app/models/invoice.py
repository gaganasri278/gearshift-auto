from datetime import datetime, timezone
from ..extensions import db


class Invoice(db.Model):
    """Billing invoice for completed or delivered vehicle jobs."""
    __tablename__ = 'invoices'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    invoice_number = db.Column(db.String(30), unique=True, nullable=False, index=True)
    job_card_id = db.Column(db.Integer, db.ForeignKey('job_cards.id', ondelete='RESTRICT'), unique=True, nullable=False)
    customer_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False, index=True)
    labor_total = db.Column(db.Numeric(10, 2), default=0.00, nullable=False)
    parts_total = db.Column(db.Numeric(10, 2), default=0.00, nullable=False)
    subtotal = db.Column(db.Numeric(10, 2), nullable=False)
    tax_rate = db.Column(db.Numeric(5, 2), default=18.00, nullable=False) # e.g. 18.00% GST snapshot
    tax_amount = db.Column(db.Numeric(10, 2), default=0.00, nullable=False)
    discount_amount = db.Column(db.Numeric(10, 2), default=0.00, nullable=False)
    total_amount = db.Column(db.Numeric(10, 2), nullable=False)
    status = db.Column(db.String(20), default='issued', nullable=False, index=True) # draft | issued | cancelled
    payment_status = db.Column(db.String(20), default='unpaid', nullable=False, index=True) # unpaid | partial | paid
    payment_method = db.Column(db.String(50), nullable=True) # cash | card | upi | netbanking | gateway
    paid_at = db.Column(db.DateTime(timezone=True), nullable=True)
    notes = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    job_card = db.relationship('JobCard', back_populates='invoice')
    customer = db.relationship('User', back_populates='invoices', foreign_keys=[customer_id])
    items = db.relationship('InvoiceItem', back_populates='invoice', cascade='all, delete-orphan', lazy='select')
    payments = db.relationship('Payment', back_populates='invoice', cascade='all, delete-orphan', order_by='Payment.created_at.desc()', lazy='select')

    VALID_STATUSES = ('draft', 'issued', 'cancelled')
    VALID_PAYMENT_STATUSES = ('unpaid', 'partial', 'paid')

    def to_dict(self):
        jc = self.job_card
        veh = jc.vehicle if jc else None
        booking = jc.booking if jc else None

        return {
            'id': self.id,
            'invoice_number': self.invoice_number,
            'job_card_id': self.job_card_id,
            'job_card_number': jc.job_card_number if jc else None,
            'booking_id': booking.id if booking else None,
            'booking_number': booking.booking_number if booking else None,
            'vehicle_id': veh.id if veh else None,
            'vehicle_plate': veh.license_plate if veh else None,
            'vehicle_make': veh.make if veh else None,
            'vehicle_model': veh.model if veh else None,
            'vehicle_details': f"{veh.make} {veh.model} ({veh.license_plate})" if veh else None,
            'customer_id': self.customer_id,
            'customer_name': self.customer.full_name if self.customer else (veh.owner.full_name if veh and veh.owner else None),
            'customer_phone': self.customer.phone if self.customer else None,
            'customer_email': self.customer.email if self.customer else None,
            'labor_total': float(self.labor_total),
            'parts_total': float(self.parts_total),
            'subtotal': float(self.subtotal),
            'tax_rate': float(self.tax_rate),
            'tax_amount': float(self.tax_amount),
            'discount_amount': float(self.discount_amount),
            'total_amount': float(self.total_amount),
            'status': self.status,
            'payment_status': self.payment_status,
            'payment_method': self.payment_method,
            'paid_at': self.paid_at.isoformat() if self.paid_at else None,
            'notes': self.notes,
            'items': [item.to_dict() for item in self.items],
            'payments': [p.to_dict() for p in self.payments],
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class InvoiceItem(db.Model):
    """Line item on an invoice."""
    __tablename__ = 'invoice_items'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    invoice_id = db.Column(db.Integer, db.ForeignKey('invoices.id', ondelete='CASCADE'), nullable=False, index=True)
    item_type = db.Column(db.String(20), nullable=False) # service | part | labor | other
    description = db.Column(db.String(255), nullable=False)
    quantity = db.Column(db.Integer, default=1, nullable=False)
    unit_price = db.Column(db.Numeric(10, 2), nullable=False)
    total_price = db.Column(db.Numeric(10, 2), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    invoice = db.relationship('Invoice', back_populates='items')

    def to_dict(self):
        return {
            'id': self.id,
            'invoice_id': self.invoice_id,
            'item_type': self.item_type,
            'description': self.description,
            'quantity': self.quantity,
            'unit_price': float(self.unit_price),
            'total_price': float(self.total_price),
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
