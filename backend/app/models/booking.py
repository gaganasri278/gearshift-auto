from datetime import datetime, timezone
from ..extensions import db


class Booking(db.Model):
    """Customer service appointment booking."""
    __tablename__ = 'bookings'
    __table_args__ = (
        # Invariant 1: Prevent double booking of same vehicle on same date and slot while active
        # active_vehicle_id is NULL for cancelled or rejected bookings, allowing multiple historic records
        db.UniqueConstraint('active_vehicle_id', 'scheduled_date', 'scheduled_slot', name='uq_active_vehicle_date_slot'),
        # Invariant 2: Database-level slot capacity enforcement
        # slot_sequence is 1..WORKSHOP_SLOT_CAPACITY for active bookings; set to NULL upon cancellation
        db.UniqueConstraint('scheduled_date', 'scheduled_slot', 'slot_sequence', name='uq_slot_capacity_sequence'),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    booking_number = db.Column(db.String(30), unique=True, nullable=False, index=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False, index=True)
    vehicle_id = db.Column(db.Integer, db.ForeignKey('vehicles.id', ondelete='RESTRICT'), nullable=False, index=True)
    
    # Partial uniqueness key for vehicle double-booking prevention:
    active_vehicle_id = db.Column(db.Integer, nullable=True, index=True)

    # Concurrency-safe slot capacity sequence key (1..CAPACITY):
    slot_sequence = db.Column(db.Integer, nullable=True, index=True)

    scheduled_date = db.Column(db.Date, nullable=False, index=True)
    scheduled_slot = db.Column(db.String(20), nullable=False) # e.g. "09:00 - 11:00"
    status = db.Column(db.String(20), default='pending', nullable=False, index=True) # pending | confirmed | rejected | in_progress | completed | cancelled
    customer_notes = db.Column(db.Text, nullable=True)
    rejection_reason = db.Column(db.Text, nullable=True)
    cancellation_reason = db.Column(db.Text, nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    customer = db.relationship('User', back_populates='bookings', foreign_keys=[user_id])
    vehicle = db.relationship('Vehicle', back_populates='bookings')
    booking_services = db.relationship('BookingService', back_populates='booking', cascade='all, delete-orphan', lazy='select')
    job_card = db.relationship('JobCard', back_populates='booking', uselist=False, lazy='select')

    VALID_STATUSES = ('pending', 'confirmed', 'rejected', 'in_progress', 'completed', 'cancelled')

    def to_dict(self):
        return {
            'id': self.id,
            'booking_number': self.booking_number,
            'user_id': self.user_id,
            'customer_name': self.customer.full_name if self.customer else None,
            'customer_phone': self.customer.phone if self.customer else None,
            'customer_email': self.customer.email if self.customer else None,
            'vehicle_id': self.vehicle_id,
            'vehicle_details': f"{self.vehicle.make} {self.vehicle.model} ({self.vehicle.license_plate})" if self.vehicle else None,
            'scheduled_date': self.scheduled_date.isoformat() if self.scheduled_date else None,
            'scheduled_slot': self.scheduled_slot,
            'status': self.status,
            'customer_notes': self.customer_notes,
            'rejection_reason': self.rejection_reason,
            'cancellation_reason': self.cancellation_reason,
            'estimated_cost': sum(float(bs.price_at_booking) for bs in self.booking_services),
            'job_card_id': self.job_card.id if self.job_card else None,
            'job_card_number': self.job_card.job_card_number if self.job_card else None,
            'services': [bs.to_dict() for bs in self.booking_services],
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


# Event listener to automatically synchronize active_vehicle_id and slot_sequence based on status
@db.event.listens_for(Booking, 'before_insert')
@db.event.listens_for(Booking, 'before_update')
def sync_active_vehicle(mapper, connection, target):
    """
    Synchronizes active_vehicle_id and slot_sequence.
    When booking is cancelled or rejected, resets both to None to free capacity and slot constraint.
    """
    if target.status in ('cancelled', 'rejected'):
        target.active_vehicle_id = None
        target.slot_sequence = None
    else:
        target.active_vehicle_id = target.vehicle_id


class BookingService(db.Model):
    """Associative model locking service price snapshot at booking time."""
    __tablename__ = 'booking_services'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    booking_id = db.Column(db.Integer, db.ForeignKey('bookings.id', ondelete='CASCADE'), nullable=False, index=True)
    service_id = db.Column(db.Integer, db.ForeignKey('services.id', ondelete='RESTRICT'), nullable=False, index=True)
    price_at_booking = db.Column(db.Numeric(10, 2), nullable=False)

    # Relationships
    booking = db.relationship('Booking', back_populates='booking_services')
    service = db.relationship('Service', back_populates='booking_associations')

    def to_dict(self):
        return {
            'id': self.id,
            'service_id': self.service_id,
            'service_name': self.service.name if self.service else None,
            'price_at_booking': float(self.price_at_booking)
        }


class SlotLock(db.Model):
    """
    Row-level lock entity used in transactions.
    """
    __tablename__ = 'slot_locks'
    __table_args__ = (
        db.UniqueConstraint('slot_date', 'slot_name', name='uq_slot_date_name'),
    )

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    slot_date = db.Column(db.Date, nullable=False, index=True)
    slot_name = db.Column(db.String(20), nullable=False, index=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
