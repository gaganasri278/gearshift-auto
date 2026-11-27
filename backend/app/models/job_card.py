from datetime import datetime, timezone
from ..extensions import db


class JobCard(db.Model):
    """Workshop operational job card for vehicle servicing."""
    __tablename__ = 'job_cards'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    job_card_number = db.Column(db.String(30), unique=True, nullable=False, index=True)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id', ondelete='RESTRICT'), unique=True, nullable=False)
    vehicle_id = db.Column(db.Integer, db.ForeignKey('vehicles.id', ondelete='RESTRICT'), nullable=False, index=True)
    mechanic_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True, index=True)
    odometer_reading_in = db.Column(db.Integer, nullable=True)
    customer_complaints = db.Column(db.Text, nullable=True)
    diagnostic_notes = db.Column(db.Text, nullable=True)
    status = db.Column(db.String(30), default='inspection', nullable=False, index=True) # inspection | parts_pending | in_progress | quality_check | completed
    labour_charge = db.Column(db.Numeric(10, 2), default=0.00, nullable=False)
    labour_description = db.Column(db.Text, nullable=True)
    started_at = db.Column(db.DateTime(timezone=True), nullable=True)
    completed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    booking = db.relationship('Booking', back_populates='job_card')
    vehicle = db.relationship('Vehicle', back_populates='job_cards')
    mechanic = db.relationship('User', back_populates='assigned_job_cards', foreign_keys=[mechanic_id])
    parts = db.relationship('JobCardPart', back_populates='job_card', cascade='all, delete-orphan', lazy='select')
    logs = db.relationship('JobCardLog', back_populates='job_card', cascade='all, delete-orphan', order_by='JobCardLog.created_at.desc()', lazy='select')
    invoice = db.relationship('Invoice', back_populates='job_card', uselist=False, lazy='select')

    VALID_STAGES = ('inspection', 'parts_pending', 'in_progress', 'quality_check', 'completed')

    def to_dict(self):
        return {
            'id': self.id,
            'job_card_number': self.job_card_number,
            'booking_id': self.booking_id,
            'booking_number': self.booking.booking_number if self.booking else None,
            'vehicle_id': self.vehicle_id,
            'vehicle_plate': self.vehicle.license_plate if self.vehicle else None,
            'vehicle_details': f"{self.vehicle.make} {self.vehicle.model}" if self.vehicle else None,
            'customer_name': self.vehicle.owner.full_name if (self.vehicle and self.vehicle.owner) else (self.booking.customer.full_name if (self.booking and self.booking.customer) else None),
            'mechanic_id': self.mechanic_id,
            'mechanic_name': self.mechanic.full_name if self.mechanic else None,
            'odometer_reading_in': self.odometer_reading_in,
            'customer_complaints': self.customer_complaints,
            'diagnostic_notes': self.diagnostic_notes,
            'status': self.status,
            'labour_charge': float(self.labour_charge) if self.labour_charge is not None else 0.0,
            'labour_description': self.labour_description,
            'parts_total': sum(float(p.total_price) for p in self.parts),
            'started_at': self.started_at.isoformat() if self.started_at else None,
            'completed_at': self.completed_at.isoformat() if self.completed_at else None,
            'parts': [p.to_dict() for p in self.parts],
            'logs': [l.to_dict() for l in self.logs],
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class JobCardPart(db.Model):
    """Billable replacement parts consumed during service."""
    __tablename__ = 'job_card_parts'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    job_card_id = db.Column(db.Integer, db.ForeignKey('job_cards.id', ondelete='CASCADE'), nullable=False, index=True)
    part_name = db.Column(db.String(150), nullable=False)
    part_number = db.Column(db.String(80), nullable=True)
    quantity = db.Column(db.Integer, default=1, nullable=False)
    unit_price = db.Column(db.Numeric(10, 2), nullable=False)
    total_price = db.Column(db.Numeric(10, 2), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    job_card = db.relationship('JobCard', back_populates='parts')

    def to_dict(self):
        return {
            'id': self.id,
            'job_card_id': self.job_card_id,
            'part_name': self.part_name,
            'part_number': self.part_number,
            'quantity': self.quantity,
            'unit_price': float(self.unit_price),
            'total_price': float(self.total_price),
            'created_at': self.created_at.isoformat() if self.created_at else None
        }


class JobCardLog(db.Model):
    """Complete timestamped status audit trail for job cards."""
    __tablename__ = 'job_card_logs'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    job_card_id = db.Column(db.Integer, db.ForeignKey('job_cards.id', ondelete='CASCADE'), nullable=False, index=True)
    updated_by_user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='SET NULL'), nullable=True)
    previous_status = db.Column(db.String(30), nullable=True)
    new_status = db.Column(db.String(30), nullable=True)
    stage = db.Column(db.String(50), nullable=False) # Mirrors new_status for backward compatibility
    notes = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    job_card = db.relationship('JobCard', back_populates='logs')
    updater = db.relationship('User')

    def to_dict(self):
        return {
            'id': self.id,
            'job_card_id': self.job_card_id,
            'updated_by_user_id': self.updated_by_user_id,
            'updated_by_name': self.updater.full_name if self.updater else 'System',
            'previous_status': self.previous_status,
            'new_status': self.new_status or self.stage,
            'stage': self.stage,
            'notes': self.notes,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
