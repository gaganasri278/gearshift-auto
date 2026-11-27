import os
import sys

# Production WSGI application instance
flask_env = os.getenv('FLASK_ENV', 'production')
from app import create_app

# Enforce secure environment variables in production
if flask_env == 'production':
    secret_key = os.getenv('SECRET_KEY', '')
    jwt_secret = os.getenv('JWT_SECRET_KEY', '')
    if not secret_key or secret_key.startswith('default-dev') or len(secret_key) < 16:
        sys.stderr.write("CRITICAL WARNING: SECRET_KEY is unset or insecure for production! Please provide a strong SECRET_KEY.\n")
    if not jwt_secret or jwt_secret.startswith('default-jwt') or len(jwt_secret) < 16:
        sys.stderr.write("CRITICAL WARNING: JWT_SECRET_KEY is unset or insecure for production! Please provide a strong JWT_SECRET_KEY.\n")

app = create_app(flask_env)

if __name__ == '__main__':
    port = int(os.getenv('PORT', 5000))
    app.run(host='0.0.0.0', port=port)
