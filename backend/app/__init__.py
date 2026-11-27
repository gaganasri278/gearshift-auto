import os
from flask import Flask, jsonify
from .config import config_by_name
from .extensions import db, migrate, jwt, cors
from .models import * # Import all models so metadata is complete
from .routes.health import health_bp
from .routes.auth import auth_bp
from .routes.vehicles import vehicles_bp
from .routes.services import services_bp
from .routes.bookings import bookings_bp
from .routes.workshop import workshop_bp
from .routes.admin import admin_bp
from .routes.invoices import invoices_bp
from .routes.notifications import notifications_bp
from .cli import register_cli_commands


def create_app(config_name=None):
    """Modular Application Factory for Vehicle Service Booking."""
    if config_name is None:
        config_name = os.getenv('FLASK_ENV', 'development')

    app = Flask(__name__)
    config_obj = config_by_name.get(config_name, config_by_name['default'])
    app.config.from_object(config_obj)

    # In production mode, enforce production database TLS configuration
    if config_name == 'production' or app.config.get('ENV') == 'production':
        from .config import resolve_production_database_uri
        app.config['SQLALCHEMY_DATABASE_URI'] = resolve_production_database_uri()

    # Ensure instance directory exists for SQLite database storage
    instance_path = os.path.join(app.root_path, '..', 'instance')
    os.makedirs(instance_path, exist_ok=True)

    # Initialize extensions
    db.init_app(app)
    migrate.init_app(app, db, render_as_batch=True) # render_as_batch ensures migration compatibility with SQLite and MySQL
    jwt.init_app(app)
    cors.init_app(app, resources={r"/api/*": {"origins": app.config['CORS_ORIGINS']}})

    # Register CLI commands
    register_cli_commands(app)

    # Register API Blueprints
    app.register_blueprint(health_bp, url_prefix='/api/v1')
    app.register_blueprint(auth_bp, url_prefix='/api/v1/auth')
    app.register_blueprint(vehicles_bp, url_prefix='/api/v1/vehicles')
    app.register_blueprint(services_bp, url_prefix='/api/v1/services')
    app.register_blueprint(bookings_bp, url_prefix='/api/v1/bookings')
    app.register_blueprint(workshop_bp, url_prefix='/api/v1')
    app.register_blueprint(admin_bp, url_prefix='/api/v1/admin')
    app.register_blueprint(invoices_bp, url_prefix='/api/v1/invoices')
    app.register_blueprint(notifications_bp, url_prefix='/api/v1/notifications')

    # JWT Error Handling Handlers
    @jwt.unauthorized_loader
    def unauthorized_callback(callback):
        return jsonify({
            'success': False,
            'error': 'Missing authorization token. Please log in.',
            'status_code': 401
        }), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(callback):
        return jsonify({
            'success': False,
            'error': 'Invalid authorization token. Please log in again.',
            'status_code': 401
        }), 401

    @jwt.expired_token_loader
    def expired_token_callback(jwt_header, jwt_payload):
        return jsonify({
            'success': False,
            'error': 'Authorization token has expired. Please log in again.',
            'status_code': 401
        }), 401

    @jwt.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload):
        from .utils.auth import is_token_revoked
        return is_token_revoked(jwt_header, jwt_payload)

    @jwt.revoked_token_loader
    def revoked_token_callback(jwt_header, jwt_payload):
        return jsonify({
            'success': False,
            'error': 'Authorization token has been revoked or account is deactivated. Please log in again.',
            'status_code': 401
        }), 401

    # Global HTTP Error Handlers
    @app.errorhandler(400)
    def bad_request_error(error):
        return jsonify({
            'success': False,
            'error': 'Bad request',
            'status_code': 400
        }), 400

    @app.errorhandler(403)
    def forbidden_error(error):
        return jsonify({
            'success': False,
            'error': 'Access denied: forbidden',
            'status_code': 403
        }), 403

    @app.errorhandler(404)
    def not_found_error(error):
        return jsonify({
            'success': False,
            'error': 'Resource not found',
            'status_code': 404
        }), 404

    @app.errorhandler(500)
    def internal_error(error):
        return jsonify({
            'success': False,
            'error': 'Internal server error occurred',
            'status_code': 500
        }), 500

    return app
