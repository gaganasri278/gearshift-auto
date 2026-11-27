from datetime import datetime, timezone
from ..extensions import db


class Notification(db.Model):
    """Persistent in-app notification record for customers, staff, or admins."""
    __tablename__ = 'notifications'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    title = db.Column(db.String(150), nullable=False)
    message = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(30), default='system', nullable=False, index=True) # booking | job_card | invoice | payment | system
    link_url = db.Column(db.String(255), nullable=True) # Direct navigation target e.g. /bookings, /invoices, /track/1
    entity_type = db.Column(db.String(50), nullable=True) # booking | job_card | invoice | payment
    entity_id = db.Column(db.Integer, nullable=True) # target entity PK
    idempotency_key = db.Column(db.String(100), unique=True, nullable=True, index=True) # Prevents duplicate notification events
    is_read = db.Column(db.Boolean, default=False, nullable=False, index=True)
    created_at = db.Column(db.DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

    user = db.relationship('User', back_populates='notifications')

    def to_dict(self):
        return {
            'id': self.id,
            'user_id': self.user_id,
            'title': self.title,
            'message': self.message,
            'category': self.category,
            'link_url': self.link_url,
            'entity_type': self.entity_type,
            'entity_id': self.entity_id,
            'is_read': self.is_read,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
