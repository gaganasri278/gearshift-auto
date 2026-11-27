from ..extensions import db
from ..models.notification import Notification


def create_notification(user_id, title, message, category='system', link_url=None, entity_type=None, entity_id=None, idempotency_key=None):
    """
    Idempotently creates a persistent notification for a user.
    If idempotency_key is provided and already exists, skips duplicate insertion.
    """
    if not user_id or not title or not message:
        return None

    if idempotency_key:
        existing = Notification.query.filter_by(idempotency_key=idempotency_key).first()
        if existing:
            return existing

    notification = Notification(
        user_id=user_id,
        title=title,
        message=message,
        category=category,
        link_url=link_url,
        entity_type=entity_type,
        entity_id=entity_id,
        idempotency_key=idempotency_key,
        is_read=False
    )
    db.session.add(notification)
    return notification
