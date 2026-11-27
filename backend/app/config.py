import os
from datetime import timedelta
from dotenv import load_dotenv

# Load environment variables from .env file
basedir = os.path.abspath(os.path.dirname(os.path.dirname(__file__)))
load_dotenv(os.path.join(basedir, '.env'))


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
    if _env_db_url.startswith('mysql://'):
        _env_db_url = _env_db_url.replace('mysql://', 'mysql+pymysql://', 1)

    # Use SQLite if fallback requested or explicit DATABASE_URL provided
    if USE_SQLITE_FALLBACK:
        SQLALCHEMY_DATABASE_URI = _env_db_url if _env_db_url else SQLITE_URI
    else:
        SQLALCHEMY_DATABASE_URI = _env_db_url if _env_db_url else MYSQL_URI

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


config_by_name = {
    'development': DevelopmentConfig,
    'testing': TestingConfig,
    'production': ProductionConfig,
    'default': DevelopmentConfig
}
