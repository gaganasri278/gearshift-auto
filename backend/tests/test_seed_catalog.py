import unittest
from decimal import Decimal

from app import create_app, db
from app.models.service import ServiceCategory, Service
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.booking import Booking, BookingService
from app.seeder import seed_catalog_data, STANDARD_CATALOG_DATA


class TestCatalogSeeding(unittest.TestCase):
    """Unit tests verifying safe, idempotent database catalog seeding."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()
        self.client = self.app.test_client()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def test_first_run_seeds_all_categories_and_services(self):
        """Initial execution must insert all 3 standard categories and 6 services."""
        self.assertEqual(ServiceCategory.query.count(), 0)
        self.assertEqual(Service.query.count(), 0)

        stats = seed_catalog_data(verbose=False)

        self.assertEqual(stats['categories_created'], 3)
        self.assertEqual(stats['categories_existing'], 0)
        self.assertEqual(stats['services_created'], 6)
        self.assertEqual(stats['services_existing'], 0)

        # Check total database counts
        self.assertEqual(ServiceCategory.query.count(), 3)
        self.assertEqual(Service.query.count(), 6)

        # Verify API endpoints reflect the newly seeded catalog
        resp_cat = self.client.get('/api/v1/services/categories')
        self.assertEqual(resp_cat.status_code, 200)
        self.assertEqual(resp_cat.get_json()['count'], 3)

        resp_svc = self.client.get('/api/v1/services')
        self.assertEqual(resp_svc.status_code, 200)
        json_svc = resp_svc.get_json()
        self.assertEqual(json_svc['count'], 6)

        # Verify INR pricing for key services
        service_prices = {s['name']: s['base_price'] for s in json_svc['data']}
        self.assertEqual(service_prices['Basic General Service'], 1499.0)
        self.assertEqual(service_prices['Comprehensive Full Service'], 4999.0)
        self.assertEqual(service_prices['Front Brake Pad Replacement'], 2450.0)
        self.assertEqual(service_prices['Complete Brake System Overhaul'], 6500.0)
        self.assertEqual(service_prices['OBD-II Computer Diagnostic Scan'], 899.0)
        self.assertEqual(service_prices['Battery & Alternator Health Check'], 499.0)

    def test_idempotent_repeated_execution(self):
        """Repeated executions must not create duplicate records or alter existing IDs."""
        first_stats = seed_catalog_data(verbose=False)
        self.assertEqual(first_stats['categories_created'], 3)
        self.assertEqual(first_stats['services_created'], 6)

        # Capture primary keys
        initial_cat_ids = {c.id for c in ServiceCategory.query.all()}
        initial_svc_ids = {s.id for s in Service.query.all()}

        # Run seeding a 2nd and 3rd time
        second_stats = seed_catalog_data(verbose=False)
        self.assertEqual(second_stats['categories_created'], 0)
        self.assertEqual(second_stats['categories_existing'], 3)
        self.assertEqual(second_stats['services_created'], 0)
        self.assertEqual(second_stats['services_existing'], 6)

        third_stats = seed_catalog_data(verbose=False)
        self.assertEqual(third_stats['categories_created'], 0)
        self.assertEqual(third_stats['categories_existing'], 3)
        self.assertEqual(third_stats['services_created'], 0)
        self.assertEqual(third_stats['services_existing'], 6)

        # Verify no duplicate records exist and IDs are untouched
        self.assertEqual(ServiceCategory.query.count(), 3)
        self.assertEqual(Service.query.count(), 6)
        self.assertEqual({c.id for c in ServiceCategory.query.all()}, initial_cat_ids)
        self.assertEqual({s.id for s in Service.query.all()}, initial_svc_ids)

    def test_preserves_existing_user_data_and_associations(self):
        """Seeding must not delete or alter users, vehicles, or existing booking associations."""
        seed_catalog_data(verbose=False)
        first_service = Service.query.first()

        # Create user, vehicle, booking
        customer = User(email="customer.test@gearshift.com", full_name="Test Customer", phone="+919876543210", role="customer")
        customer.set_password("Password@123")
        db.session.add(customer)
        db.session.flush()

        vehicle = Vehicle(user_id=customer.id, vin="VINTEST1234567890", make="Honda", model="City", year=2022, license_plate="KA01AB1234")
        db.session.add(vehicle)
        db.session.flush()

        from datetime import date
        booking = Booking(
            booking_number="BK-TEST-SEED-001",
            user_id=customer.id,
            vehicle_id=vehicle.id,
            scheduled_date=date(2026, 12, 1),
            scheduled_slot="09:00 - 11:00",
            status="confirmed"
        )
        db.session.add(booking)
        db.session.flush()

        assoc = BookingService(
            booking_id=booking.id,
            service_id=first_service.id,
            price_at_booking=first_service.base_price
        )
        db.session.add(assoc)
        db.session.commit()

        # Re-run seeding
        stats = seed_catalog_data(verbose=False)
        self.assertEqual(stats['categories_created'], 0)
        self.assertEqual(stats['services_created'], 0)

        # Assert user data and booking associations are preserved completely
        self.assertEqual(User.query.count(), 1)
        self.assertEqual(Vehicle.query.count(), 1)
        self.assertEqual(Booking.query.count(), 1)
        self.assertEqual(BookingService.query.count(), 1)
        self.assertEqual(BookingService.query.first().service_id, first_service.id)

    def test_flask_cli_commands(self):
        """CLI commands 'flask seed-catalog' and 'flask seed-db' must succeed."""
        runner = self.app.test_cli_runner()

        # Invoke seed-catalog
        res1 = runner.invoke(args=['seed-catalog'])
        self.assertEqual(res1.exit_code, 0)
        self.assertIn("Service catalog seeding complete", res1.output)

        # Invoke seed-db (alias)
        res2 = runner.invoke(args=['seed-db'])
        self.assertEqual(res2.exit_code, 0)
        self.assertIn("Database catalog seed complete", res2.output)

    def test_transaction_rollback_on_failure(self):
        """Simulated failure during seeding must trigger transaction rollback and re-raise exception."""
        from unittest.mock import patch
        self.assertEqual(ServiceCategory.query.count(), 0)

        with patch.object(db.session, 'commit', side_effect=RuntimeError("Simulated DB Crash")):
            with self.assertRaises(RuntimeError):
                seed_catalog_data(verbose=False)

        # Confirm rollback left 0 committed categories or services
        self.assertEqual(ServiceCategory.query.count(), 0)
        self.assertEqual(Service.query.count(), 0)


if __name__ == '__main__':
    unittest.main()
