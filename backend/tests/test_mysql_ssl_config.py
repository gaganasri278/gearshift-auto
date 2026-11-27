import os
import tempfile
import unittest
import sqlalchemy
from sqlalchemy.engine.url import make_url

from app import create_app
from app.config import (
    DEFAULT_RENDER_SECRET_CA_PATH,
    normalize_database_url,
    resolve_production_database_uri,
)


class TestMySQLSSLConfiguration(unittest.TestCase):
    """Unit tests for MySQL TLS and CA certificate configuration."""

    def test_url_scheme_normalization(self):
        """mysql:// must be normalized to mysql+pymysql:// for PyMySQL driver compatibility."""
        raw_url = "mysql://avnadmin:SecretPass123@mysql-aiven.example.com:12345/defaultdb"
        normalized = normalize_database_url(raw_url, is_production=False)
        self.assertTrue(normalized.startswith("mysql+pymysql://"))
        self.assertIn("mysql-aiven.example.com:12345/defaultdb", normalized)

    def test_strip_incompatible_ssl_mode_parameters(self):
        """PyMySQL crashes on ssl-mode and ssl_mode; normalize_database_url must strip them."""
        for bad_param in ["?ssl-mode=REQUIRED", "?ssl_mode=REQUIRED", "&ssl-mode=REQUIRED"]:
            raw_url = f"mysql://avnadmin:SecretPass123@mysql-aiven.example.com:12345/defaultdb{bad_param}"
            normalized = normalize_database_url(raw_url, is_production=False)
            self.assertNotIn("ssl-mode", normalized)
            self.assertNotIn("ssl_mode", normalized)

    def test_production_fails_safely_when_ca_missing(self):
        """In production, missing CA certificate at /etc/secrets/ca.pem must raise FileNotFoundError."""
        raw_url = "mysql://avnadmin:SecretPass123@mysql-aiven.example.com:12345/defaultdb?ssl-mode=REQUIRED"
        # Ensure default secret path does not exist on test machine
        if not os.path.exists(DEFAULT_RENDER_SECRET_CA_PATH):
            with self.assertRaises(FileNotFoundError) as ctx:
                normalize_database_url(raw_url, is_production=True)
            self.assertIn("/etc/secrets/ca.pem", str(ctx.exception))
            self.assertIn("Render Secret File", str(ctx.exception))

    def test_production_fails_safely_when_custom_ca_missing(self):
        """In production, missing CA certificate specified via MYSQL_SSL_CA must raise FileNotFoundError."""
        non_existent_path = "/tmp/does_not_exist_ca_cert.pem"
        raw_url = "mysql://avnadmin:SecretPass123@mysql-aiven.example.com:12345/defaultdb"
        with self.assertRaises(FileNotFoundError) as ctx:
            normalize_database_url(raw_url, is_production=True, ssl_ca_path=non_existent_path)
        self.assertIn(non_existent_path, str(ctx.exception))

    def test_valid_ca_configures_ssl_ca_and_hostname_verification(self):
        """When a valid CA file is present, ssl_ca and ssl_check_hostname=true must be attached."""
        with tempfile.NamedTemporaryFile(suffix=".pem", delete=False) as f:
            f.write(b"-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----\n")
            temp_ca_path = f.name

        try:
            raw_url = "mysql://avnadmin:SecretPass123@mysql-aiven.example.com:12345/defaultdb"
            normalized = normalize_database_url(raw_url, is_production=True, ssl_ca_path=temp_ca_path)

            self.assertIn("ssl_ca", normalized)
            self.assertIn("ssl_check_hostname=true", normalized)

            # Verify SQLAlchemy PyMySQL dialect converts them correctly
            url_obj = make_url(normalized)
            engine = sqlalchemy.create_engine(url_obj)
            _, connect_params = engine.dialect.create_connect_args(url_obj)

            self.assertIn("ssl", connect_params)
            ssl_opts = connect_params["ssl"]
            self.assertEqual(ssl_opts["ca"], temp_ca_path)
            self.assertTrue(ssl_opts["check_hostname"])
            self.assertNotIn("ssl-mode", connect_params)
            self.assertNotIn("ssl_mode", connect_params)
        finally:
            if os.path.exists(temp_ca_path):
                os.remove(temp_ca_path)

    def test_env_var_override_mysql_ssl_ca(self):
        """MYSQL_SSL_CA environment variable must be honored."""
        with tempfile.NamedTemporaryFile(suffix=".pem", delete=False) as f:
            f.write(b"-----BEGIN CERTIFICATE-----\nFAKE\n-----END CERTIFICATE-----\n")
            temp_ca_path = f.name

        old_env = os.environ.get("MYSQL_SSL_CA")
        try:
            os.environ["MYSQL_SSL_CA"] = temp_ca_path
            raw_url = "mysql://avnadmin:SecretPass123@mysql-aiven.example.com:12345/defaultdb"
            normalized = normalize_database_url(raw_url, is_production=True)
            self.assertIn("ssl_ca", normalized)
            url_obj = make_url(normalized)
            self.assertEqual(url_obj.query["ssl_ca"], temp_ca_path)
            self.assertEqual(url_obj.query["ssl_check_hostname"], "true")
        finally:
            if old_env is None:
                os.environ.pop("MYSQL_SSL_CA", None)
            else:
                os.environ["MYSQL_SSL_CA"] = old_env
            if os.path.exists(temp_ca_path):
                os.remove(temp_ca_path)

    def test_create_app_production_fails_when_ca_missing(self):
        """create_app('production') must abort with FileNotFoundError when CA is absent."""
        if not os.path.exists(DEFAULT_RENDER_SECRET_CA_PATH) and "MYSQL_SSL_CA" not in os.environ:
            with self.assertRaises(FileNotFoundError):
                create_app("production")

    def test_create_app_testing_unaffected(self):
        """create_app('testing') must continue using sqlite:///:memory: without requiring CA."""
        app = create_app("testing")
        self.assertEqual(app.config["SQLALCHEMY_DATABASE_URI"], "sqlite:///:memory:")
        self.assertTrue(app.config["TESTING"])


if __name__ == "__main__":
    unittest.main()
