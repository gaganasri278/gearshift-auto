from flask import Blueprint, jsonify
from datetime import datetime, timezone
import os

health_bp = Blueprint('health', __name__)

@health_bp.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint to verify backend status and API connectivity."""
    return jsonify({
        'status': 'healthy',
        'service': 'Vehicle Service Booking Backend API',
        'version': '1.0.0',
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'environment': os.getenv('FLASK_ENV', 'development'),
        'database_target': 'SQLite (Development Fallback)' if os.getenv('USE_SQLITE_FALLBACK', 'True').lower() == 'true' else 'MySQL'
    }), 200
