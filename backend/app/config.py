import os
from datetime import timedelta
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
from dotenv import load_dotenv

# Load environment variables from .env file
basedir = os.path.abspath(os.path.dirname(os.path.dirname(__file__)))
load_dotenv(os.path.join(basedir, '.env'))

DEFAULT_RENDER_SECRET_CA_PATH = '/etc/secrets/ca.pem'


def normalize_database_url(raw_url, is_production=False, ssl_ca_path=None):
    """
    Normalizes a MySQL connection URL for SQLAlchemy + PyMySQL.
    - Converts mysql:// to mysql+pymysql://.
    - Strips incompatible query parameters (e.g. ssl-mode, ssl_mode) that crash PyMySQL.
    - Configures secure TLS with CA certificate and strict hostname verification.
    - Fails safely in production if the CA certificate file is missing.
    """
    if not raw_url:
        return ''

    url = raw_url.strip()
    if url.startswith('mysql://'):
        url = 'mysql+pymysql://' + url[len('mysql://'):]

    if not url.startswith('mysql+pymysql://'):
        return url

    # Handle URLs where first parameter erroneously started with & instead of ?
    if '?' not in url and '&' in url:
        url = url.replace('&', '?', 1)

    parsed = urlparse(url)
    query_params = parse_qs(parsed.query, keep_blank_values=False)

    # Strip incompatible parameters that crash PyMySQL's Connection.__init__
    query_params.pop('ssl-mode', None)
    query_params.pop('ssl_mode', None)

    # Determine CA certificate path:
    # 1. Existing ssl_ca in query parameters
    # 2. Explicit ssl_ca_path parameter
    # 3. MYSQL_SSL_CA environment variable
    # 4. Default Render Secret File path (/etc/secrets/ca.pem)
    existing_ca = query_params.get('ssl_ca', [None])[0]
    target_ca = (
        existing_ca or
        ssl_ca_path or
        os.getenv('MYSQL_SSL_CA') or
        (DEFAULT_RENDER_SECRET_CA_PATH if (is_production or os.path.exists(DEFAULT_RENDER_SECRET_CA_PATH)) else None)
    )

    if target_ca:
        if not os.path.exists(target_ca):
            if is_production or os.getenv('FLASK_ENV') == 'production':
                raise FileNotFoundError(
                    f"Production MySQL TLS configuration error: CA certificate file not found at '{target_ca}'. "
                    f"Please mount Aiven's CA certificate as a Render Secret File at '{DEFAULT_RENDER_SECRET_CA_PATH}' "
                    f"or configure MYSQL_SSL_CA to point to a valid CA certificate file."
                )
        else:
            query_params['ssl_ca'] = [target_ca]
            if 'ssl_check_hostname' not in query_params:
                query_params['ssl_check_hostname'] = ['true']
    elif is_production or os.getenv('FLASK_ENV') == 'production':
        raise FileNotFoundError(
            f"Production MySQL TLS configuration error: Aiven MySQL requires secure TLS verification, but no CA "
            f"certificate was found at '{DEFAULT_RENDER_SECRET_CA_PATH}'. "
            f"Please download the CA certificate from Aiven Console and add it as a Render Secret File mounted at '{DEFAULT_RENDER_SECRET_CA_PATH}'."
        )

    flat_query = []
    for k, v_list in query_params.items():
        for v in v_list:
            flat_query.append((k, v))
    new_query = urlencode(flat_query)

    return urlunparse((
        parsed.scheme,
        parsed.netloc,
        parsed.path,
        parsed.params,
        new_query,
        parsed.fragment
    ))


def resolve_production_database_uri():
    """Resolves and validates the production MySQL URI with mandatory TLS CA verification."""
    raw = (os.getenv('DATABASE_URL') or '').strip()
    if not raw:
        raw = Config.MYSQL_URI
    return normalize_database_url(raw, is_production=True)



class Config:
    """Base configuration."""
    SECRET_KEY = os.getenv('SECRET_KEY', 'default-dev-secret-key-change-me')
    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY', 'default-jwt-secret-key-change-me')
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=12)
    JWT_REFRESH_TOKEN_EXPIRES = timedelta(days=30)
    
    # Database Configuration
    DB_USER = os.getenv('DB_USER', 'root')
    DB_PASSWORD = os.getenv('DB_PASSWORD', '')
    DB_HOST = os.getenv('DB_HOST', '127.0.0.1')
    DB_PORT = os.getenv('DB_PORT', '3306')
    DB_NAME = os.getenv('DB_NAME', 'vehicle_service_booking')
    USE_SQLITE_FALLBACK = os.getenv('USE_SQLITE_FALLBACK', 'True').lower() in ('true', '1', 't')

    # Construct MySQL URI
    MYSQL_URI = f"mysql+pymysql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}?charset=utf8mb4"
    SQLITE_URI = f"sqlite:///{os.path.join(basedir, 'instance', 'vehicle_service.db')}"

    # Normalize DATABASE_URL if provided (e.g. from cloud managed MySQL providers like Aiven, AWS RDS, DigitalOcean)
    _env_db_url = (os.getenv('DATABASE_URL') or '').strip()
    _is_prod = os.getenv('FLASK_ENV') == 'production'

    # Use SQLite if fallback requested or explicit DATABASE_URL provided
    if USE_SQLITE_FALLBACK and not _env_db_url:
        SQLALCHEMY_DATABASE_URI = SQLITE_URI
    else:
        _target_raw = _env_db_url if _env_db_url else MYSQL_URI
        SQLALCHEMY_DATABASE_URI = normalize_database_url(_target_raw, is_production=_is_prod)

    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = {
        'pool_size': 10,
        'max_overflow': 20,
        'pool_recycle': 280,
        'pool_pre_ping': True
    } if not SQLALCHEMY_DATABASE_URI.startswith('sqlite') else {}

    # Currency and Localization Settings (Indian Rupees)
    DEFAULT_CURRENCY = 'INR'
    CURRENCY_SYMBOL = '₹'
    CURRENCY_LOCALE = 'en_IN'
    DEFAULT_GST_RATE = 18.0  # 18% standard GST for automotive repair services in India

    # Razorpay Gateway Configuration (Configurable via environment)
    RAZORPAY_KEY_ID = os.getenv('RAZORPAY_KEY_ID', '')
    RAZORPAY_KEY_SECRET = os.getenv('RAZORPAY_KEY_SECRET', '')
    RAZORPAY_WEBHOOK_SECRET = os.getenv('RAZORPAY_WEBHOOK_SECRET', '')

    # Workshop / Business Details (Strictly configurable; unconfigured fields return None)
    WORKSHOP_NAME = os.getenv('WORKSHOP_NAME', 'GearShift Auto Workshop')
    WORKSHOP_ADDRESS = os.getenv('WORKSHOP_ADDRESS', None)
    WORKSHOP_PHONE = os.getenv('WORKSHOP_PHONE', None)
    WORKSHOP_EMAIL = os.getenv('WORKSHOP_EMAIL', None)
    WORKSHOP_GSTIN = os.getenv('WORKSHOP_GSTIN', None)
    WORKSHOP_WEBSITE = os.getenv('WORKSHOP_WEBSITE', None)
    WORKSHOP_STATE = os.getenv('WORKSHOP_STATE', 'KA') # Workshop jurisdiction state (e.g. KA for Karnataka)
    WORKSHOP_WARRANTY_TERMS = os.getenv('WORKSHOP_WARRANTY_TERMS', None)
    DEFAULT_TAX_TYPE = os.getenv('DEFAULT_TAX_TYPE', 'intrastate') # intrastate (CGST+SGST) vs interstate (IGST)

    # CORS Configuration supporting multiple domains, wildcard, and trailing slash normalization
    _raw_cors = os.getenv('CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173').strip()
    if _raw_cors == '*':
        CORS_ORIGINS = ['*']
    else:
        _origins_set = set()
        for _o in _raw_cors.split(','):
            _clean = _o.strip().rstrip('/')
            if _clean:
                _origins_set.add(_clean)
                _origins_set.add(f"{_clean}/")
        CORS_ORIGINS = list(_origins_set) if _origins_set else ['http://localhost:5173', 'http://127.0.0.1:5173']


class DevelopmentConfig(Config):
    """Development configuration."""
    DEBUG = True
    ENV = 'development'


class TestingConfig(Config):
    """Testing configuration."""
    TESTING = True
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'


class ProductionConfig(Config):
    """Production configuration."""
    DEBUG = False
    ENV = 'production'
    USE_SQLITE_FALLBACK = False

    @classmethod
    def get_database_uri(cls):
        return resolve_production_database_uri()


config_by_name = {
    'development': DevelopmentConfig,
    'testing': TestingConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}
