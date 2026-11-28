import os
import unittest
from unittest.mock import patch
from sqlalchemy.exc import SQLAlchemyError

from app import create_app, db
from app.models.user import User
from app.models.service import ServiceCategory, Service
from app.models.vehicle import Vehicle
from app.models.booking import Booking
from app.cli import seed_admin_command


class TestSeedAdminCommand(unittest.TestCase):
    """Test suite for the hardened flask seed-admin CLI command."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        self.runner = self.app.test_cli_runner()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def test_successful_admin_creation_via_env(self):
        """Valid env vars should create an active admin with properly hashed password."""
        env = {
            'INITIAL_ADMIN_EMAIL': 'master.admin@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': 'SuperSecretPassword2026!',
            'INITIAL_ADMIN_NAME': 'Master Administrator',
            'INITIAL_ADMIN_PHONE': '+1-555-0199'
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertEqual(result.exit_code, 0, msg=result.output)
        self.assertIn("Initial Administrator account created successfully", result.output)
        self.assertIn("master.admin@gearshift.com", result.output)
        # Ensure password is NEVER leaked in output
        self.assertNotIn("SuperSecretPassword2026!", result.output)

        admin = User.query.filter_by(email='master.admin@gearshift.com').first()
        self.assertIsNotNone(admin)
        self.assertEqual(admin.role, 'admin')
        self.assertEqual(admin.full_name, 'Master Administrator')
        self.assertEqual(admin.phone, '+1-555-0199')
        self.assertTrue(admin.is_active)
        self.assertTrue(admin.check_password('SuperSecretPassword2026!'))
        self.assertFalse(admin.check_password('WrongPassword'))

    def test_missing_password_fails(self):
        """Missing password must abort with non-zero exit code and not create user."""
        env = {
            'INITIAL_ADMIN_EMAIL': 'admin.nopass@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': '',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn("password is required", result.output.lower())
        self.assertIsNone(User.query.filter_by(email='admin.nopass@gearshift.com').first())

    def test_weak_password_fails(self):
        """Password shorter than 8 characters must fail with non-zero exit code."""
        env = {
            'INITIAL_ADMIN_EMAIL': 'admin.weak@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': 'short',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn("at least 8 characters", result.output)
        self.assertIsNone(User.query.filter_by(email='admin.weak@gearshift.com').first())

    def test_invalid_email_fails(self):
        """Invalid email address format must abort with non-zero exit code."""
        env = {
            'INITIAL_ADMIN_EMAIL': 'invalid-email-address',
            'INITIAL_ADMIN_PASSWORD': 'ValidPassword123!',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn("Invalid administrator email", result.output)
        self.assertEqual(User.query.count(), 0)

    def test_duplicate_execution_idempotency(self):
        """Repeated execution must skip creation, not error out, and leave user unmodified."""
        env = {
            'INITIAL_ADMIN_EMAIL': 'idempotent.admin@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': 'SecureMasterPass2026!',
            'INITIAL_ADMIN_NAME': 'Initial Name',
            'INITIAL_ADMIN_PHONE': '+1-555-0100'
        }
        # First execution
        res1 = self.runner.invoke(seed_admin_command, env=env)
        self.assertEqual(res1.exit_code, 0)
        admin1 = User.query.filter_by(email='idempotent.admin@gearshift.com').first()
        initial_id = admin1.id

        # Second execution with different name in env
        env2 = dict(env, INITIAL_ADMIN_NAME='Changed Name')
        res2 = self.runner.invoke(seed_admin_command, env=env2)
        self.assertEqual(res2.exit_code, 0)
        self.assertIn("already exists", res2.output)
        self.assertIn("Skipping", res2.output)

        # Confirm count is still 1 and original fields are unmodified
        self.assertEqual(User.query.filter_by(email='idempotent.admin@gearshift.com').count(), 1)
        admin_after = User.query.filter_by(email='idempotent.admin@gearshift.com').first()
        self.assertEqual(admin_after.id, initial_id)
        self.assertEqual(admin_after.full_name, 'Initial Name')

    def test_existing_customer_email_aborts_without_role_change(self):
        """If email belongs to an existing customer, abort safely without modifying role."""
        customer = User(
            email='existing.customer@example.com',
            full_name='Valued Customer',
            phone='+1-555-8888',
            role='customer',
            is_active=True
        )
        customer.set_password('CustomerPass123!')
        db.session.add(customer)
        db.session.commit()
        cust_id = customer.id

        env = {
            'INITIAL_ADMIN_EMAIL': 'existing.customer@example.com',
            'INITIAL_ADMIN_PASSWORD': 'NewAdminPass123!',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn("already exists with role 'customer'", result.output)
        self.assertIn("Cannot overwrite or convert", result.output)

        # Verify customer record is unchanged
        db.session.expire_all()
        reloaded = db.session.get(User, cust_id)
        self.assertEqual(reloaded.role, 'customer')
        self.assertEqual(reloaded.full_name, 'Valued Customer')
        self.assertTrue(reloaded.check_password('CustomerPass123!'))

    def test_existing_staff_email_aborts_without_role_change(self):
        """If email belongs to an existing staff member, abort safely without modifying role."""
        staff = User(
            email='existing.staff@gearshift.com',
            full_name='Workshop Technician',
            phone='+1-555-7777',
            role='staff',
            is_active=True
        )
        staff.set_password('StaffPass123!')
        db.session.add(staff)
        db.session.commit()
        staff_id = staff.id

        env = {
            'INITIAL_ADMIN_EMAIL': 'existing.staff@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': 'NewAdminPass123!',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn("already exists with role 'staff'", result.output)
        self.assertIn("Cannot overwrite or convert", result.output)

        # Verify staff record is unchanged
        db.session.expire_all()
        reloaded = db.session.get(User, staff_id)
        self.assertEqual(reloaded.role, 'staff')
        self.assertEqual(reloaded.full_name, 'Workshop Technician')
        self.assertTrue(reloaded.check_password('StaffPass123!'))

    def test_production_mode_requires_explicit_env_vars(self):
        """In production mode, command must refuse to run if env vars are unset."""
        env = {
            'FLASK_ENV': 'production',
            'INITIAL_ADMIN_EMAIL': '',
            'INITIAL_ADMIN_PASSWORD': '',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertNotEqual(result.exit_code, 0)
        self.assertIn("INITIAL_ADMIN_EMAIL is required", result.output)

    def test_transaction_rollback_on_database_error(self):
        """A database commit failure must trigger rollback and exit with non-zero status."""
        env = {
            'INITIAL_ADMIN_EMAIL': 'rollback.admin@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': 'RollbackPass123!',
        }
        with patch.object(db.session, 'commit', side_effect=SQLAlchemyError("Connection dropped")):
            result = self.runner.invoke(seed_admin_command, env=env)
            self.assertNotEqual(result.exit_code, 0)
            self.assertIn("Database error during administrator provisioning", result.output)

        # Ensure no user persisted
        self.assertIsNone(User.query.filter_by(email='rollback.admin@gearshift.com').first())

    def test_preserves_existing_user_and_business_data(self):
        """Seeding administrator must not delete or alter any existing business data."""
        # Setup existing customer, category, vehicle, and booking
        cat = ServiceCategory(name='Test Category', description='Standard category description')
        db.session.add(cat)
        db.session.flush()

        svc = Service(name='Brake Check', category_id=cat.id, base_price=500.0, estimated_hours=1.0)
        cust = User(email='prior.customer@test.com', full_name='Prior Customer', phone='+1-555-9999', role='customer')
        cust.set_password('CustomerPass1!')
        db.session.add_all([svc, cust])
        db.session.flush()

        veh = Vehicle(user_id=cust.id, make='Honda', model='Civic', year=2021, license_plate='KA-01-AB-1234')
        db.session.add(veh)
        db.session.flush()

        from datetime import date
        bk = Booking(
            booking_number='BK-SEED-TEST-001',
            user_id=cust.id,
            vehicle_id=veh.id,
            scheduled_date=date(2026, 12, 1),
            scheduled_slot='09:00 - 11:00',
            status='confirmed'
        )
        db.session.add(bk)
        db.session.commit()

        initial_users_count = User.query.count()
        initial_vehicles_count = Vehicle.query.count()
        initial_bookings_count = Booking.query.count()

        # Seed new admin
        env = {
            'INITIAL_ADMIN_EMAIL': 'new.admin@gearshift.com',
            'INITIAL_ADMIN_PASSWORD': 'AdminNewPassword2026!',
        }
        result = self.runner.invoke(seed_admin_command, env=env)
        self.assertEqual(result.exit_code, 0)

        # Verify admin added, but customer, vehicle, and booking records remain untouched
        self.assertEqual(User.query.count(), initial_users_count + 1)
        self.assertEqual(Vehicle.query.count(), initial_vehicles_count)
        self.assertEqual(Booking.query.count(), initial_bookings_count)

        reloaded_cust = User.query.filter_by(email='prior.customer@test.com').first()
        self.assertEqual(reloaded_cust.role, 'customer')
        self.assertTrue(reloaded_cust.check_password('CustomerPass1!'))


if __name__ == '__main__':
    unittest.main()
