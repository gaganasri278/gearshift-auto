from datetime import datetime, timezone
from ..extensions import db


class Vehicle(db.Model):
    """Customer registered vehicle entity."""
    __tablename__ = 'vehicles'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    license_plate = db.Column(db.String(30), unique=True, nullable=False, index=True)
    make = db.Column(db.String(60), nullable=False)
    model = db.Column(db.String(60), nullable=False)
    year = db.Column(db.Integer, nullable=False)
    vin = db.Column(db.String(50), nullable=True)
    current_mileage = db.Column(db.Integer, default=0, nullable=False)
    fuel_type = db.Column(db.String(20), default='petrol', nullable=False) # petrol | diesel | electric | hybrid | cng
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

    # Relationships
    owner = db.relationship('User', back_populates='vehicles')
    bookings = db.relationship('Booking', back_populates='vehicle', lazy='select')
    job_cards = db.relationship('JobCard', back_populates='vehicle', lazy='select')

    VALID_FUEL_TYPES = ('petrol', 'diesel', 'electric', 'hybrid', 'cng')

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'license_plate': self.license_plate,
            'make': self.make,
            'model': self.model,
            'year': self.year,
            'vin': self.vin,
            'current_mileage': self.current_mileage,
            'fuel_type': self.fuel_type,
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }

    def __repr__(self):
        return f"<Vehicle {self.license_plate} ({self.make} {self.model})>"
