from flask import Blueprint, request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity
from ..extensions import db
from ..models.notification import Notification

notifications_bp = Blueprint('notifications', __name__)


@notifications_bp.route('', methods=['GET'])
@jwt_required()
def list_notifications():
    """
    Lists notifications for the authenticated user, ordered newest first.
    Query params: ?unread_only=true|false, ?limit=20
    """
    user_id = int(get_jwt_identity())
    unread_only = request.args.get('unread_only', 'false').lower() == 'true'
    limit = min(50, max(1, request.args.get('limit', 20, type=int)))

    query = Notification.query.filter_by(user_id=user_id)
    if unread_only:
        query = query.filter_by(is_read=False)

    unread_count = Notification.query.filter_by(user_id=user_id, is_read=False).count()
    notifications = query.order_by(Notification.created_at.desc()).limit(limit).all()

    return jsonify({
        'success': True,
        'unread_count': unread_count,
        'count': len(notifications),
        'data': [n.to_dict() for n in notifications]
    }), 200


@notifications_bp.route('/<int:notification_id>/read', methods=['PATCH'])
@jwt_required()
def mark_notification_read(notification_id):
    """Marks a single notification as read, enforcing user ownership."""
    user_id = int(get_jwt_identity())
    notification = db.session.get(Notification, notification_id)
    if not notification:
        return jsonify({'success': False, 'error': 'Notification not found'}), 404

    if notification.user_id != user_id:
        return jsonify({'success': False, 'error': 'Forbidden. Cannot modify another user\'s notification.'}), 403

    notification.is_read = True
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'Notification marked as read.',
        'data': notification.to_dict()
    }), 200


@notifications_bp.route('/mark-all-read', methods=['POST'])
@jwt_required()
def mark_all_notifications_read():
    """Marks all unread notifications for the current user as read."""
    user_id = int(get_jwt_identity())
    Notification.query.filter_by(user_id=user_id, is_read=False).update({'is_read': True})
    db.session.commit()

    return jsonify({
        'success': True,
        'message': 'All notifications marked as read.'
    }), 200
