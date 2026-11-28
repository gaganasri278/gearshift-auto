import unittest
from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy import event

from app import create_app
from app.extensions import db
from app.models.user import User
from app.models.vehicle import Vehicle
from app.models.service import ServiceCategory, Service
from app.models.booking import Booking, BookingService
from app.models.job_card import JobCard, JobCardPart, JobCardLog
from app.models.invoice import Invoice, InvoiceItem
from flask_jwt_extended import create_access_token


class TestEagerLoadingOptimization(unittest.TestCase):
    """
    Performance test suite verifying Priority 1 eager loading:
    ensures list endpoints for bookings, job cards, and invoices
    execute with bounded query counts and no N+1 query cascades.
    """

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()
        db.create_all()

        # Seed test data
        self.admin = User(
            email='admin@test.com',
            full_name='Test Admin',
            phone='9999999999',
            role='admin',
            is_active=True
        )
        self.admin.set_password('Admin@123')

        self.mechanic = User(
            email='tech@test.com',
            full_name='Lead Technician',
            phone='8888888888',
            role='staff',
            is_active=True
        )
        self.mechanic.set_password('Tech@123')

        self.customer = User(
            email='customer@test.com',
            full_name='Customer One',
            phone='9876543210',
            role='customer',
            is_active=True
        )
        self.customer.set_password('Customer@123')

        db.session.add_all([self.admin, self.mechanic, self.customer])
        db.session.commit()

        self.category = ServiceCategory(name='General Service', description='Routine service')
        db.session.add(self.category)
        db.session.commit()

        self.service1 = Service(
            category_id=self.category.id,
            name='Engine Oil Change',
            base_price=1500.0,
            estimated_hours=1.0,
            is_active=True
        )
        self.service2 = Service(
            category_id=self.category.id,
            name='Brake Pad Replacement',
            base_price=2200.0,
            estimated_hours=1.5,
            is_active=True
        )
        db.session.add_all([self.service1, self.service2])
        db.session.commit()

        # Create multiple vehicles and bookings
        self.vehicles = []
        self.bookings = []
        self.job_cards = []
        self.invoices = []

        for i in range(1, 6):
            veh = Vehicle(
                user_id=self.customer.id,
                make='Hyundai',
                model=f'i20 Variant {i}',
                year=2021,
                license_plate=f'KA01AB100{i}',
                current_mileage=15000 + i * 1000
            )
            db.session.add(veh)
            db.session.flush()
            self.vehicles.append(veh)

            bk = Booking(
                booking_number=f'BK-20261128-000{i}',
                user_id=self.customer.id,
                vehicle_id=veh.id,
                scheduled_date=date(2026, 12, i),
                scheduled_slot='09:00 - 11:00',
                status='confirmed'
            )
            db.session.add(bk)
            db.session.flush()

            bs1 = BookingService(booking_id=bk.id, service_id=self.service1.id, price_at_booking=1500.0)
            bs2 = BookingService(booking_id=bk.id, service_id=self.service2.id, price_at_booking=2200.0)
            db.session.add_all([bs1, bs2])
            db.session.flush()
            self.bookings.append(bk)

            jc = JobCard(
                job_card_number=f'JC-20261128-000{i}',
                booking_id=bk.id,
                vehicle_id=veh.id,
                mechanic_id=self.mechanic.id,
                status='in_progress',
                odometer_reading_in=15000 + i * 1000,
                labour_charge=Decimal('800.00'),
                labour_description='Standard periodic inspection'
            )
            db.session.add(jc)
            db.session.flush()

            part1 = JobCardPart(
                job_card_id=jc.id,
                part_name='Synthetic Oil 5W-30',
                part_number=f'OIL-{i}',
                quantity=1,
                unit_price=Decimal('1200.00'),
                total_price=Decimal('1200.00')
            )
            log1 = JobCardLog(
                job_card_id=jc.id,
                updated_by_user_id=self.mechanic.id,
                previous_status='inspection',
                new_status='in_progress',
                stage='in_progress',
                notes='Started diagnostics'
            )
            db.session.add_all([part1, log1])
            db.session.flush()
            self.job_cards.append(jc)

            inv = Invoice(
                invoice_number=f'INV-20261128-000{i}',
                job_card_id=jc.id,
                customer_id=self.customer.id,
                labor_total=Decimal('800.00'),
                parts_total=Decimal('1200.00'),
                subtotal=Decimal('2000.00'),
                tax_rate=Decimal('18.00'),
                tax_amount=Decimal('360.00'),
                discount_amount=Decimal('0.00'),
                total_amount=Decimal('2360.00'),
                status='issued',
                payment_status='unpaid'
            )
            db.session.add(inv)
            db.session.flush()

            inv_item = InvoiceItem(
                invoice_id=inv.id,
                item_type='labor',
                description='Labour charge',
                quantity=1,
                unit_price=Decimal('800.00'),
                total_price=Decimal('800.00')
            )
            db.session.add(inv_item)
            self.invoices.append(inv)

        db.session.commit()

        # JWT tokens
        self.admin_token = create_access_token(
            identity=str(self.admin.id),
            additional_claims={'role': 'admin', 'email': self.admin.email}
        )
        self.staff_token = create_access_token(
            identity=str(self.mechanic.id),
            additional_claims={'role': 'staff', 'email': self.mechanic.email}
        )
        self.customer_token = create_access_token(
            identity=str(self.customer.id),
            additional_claims={'role': 'customer', 'email': self.customer.email}
        )

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def _count_queries(self, func):
        queries = []
        def handler(conn, cursor, statement, parameters, context, executemany):
            queries.append(statement)

        event.listen(db.engine, 'before_cursor_execute', handler)
        try:
            result = func()
        finally:
            event.remove(db.engine, 'before_cursor_execute', handler)
        return result, len(queries), queries

    def test_list_bookings_query_count_bounded(self):
        """Verify GET /api/v1/bookings executes with bounded queries (O(1), not O(N))."""
        def call_endpoint():
            return self.client.get(
                '/api/v1/bookings',
                headers={'Authorization': f'Bearer {self.admin_token}'}
            )

        resp, count, queries = self._count_queries(call_endpoint)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(len(data['data']), 5)
        
        # Verify structure
        b0 = data['data'][0]
        self.assertIn('customer_name', b0)
        self.assertIn('vehicle_details', b0)
        self.assertIn('services', b0)
        self.assertIn('estimated_cost', b0)
        self.assertEqual(len(b0['services']), 2)

        # Without eager loading, 5 bookings with services & vehicles trigger 17+ queries.
        # With eager loading (joinedload + selectinload), it must be <= 3 queries.
        self.assertLessEqual(count, 3, f"Query count too high: {count}. Expected <= 3.")

    def test_list_job_cards_query_count_bounded(self):
        """Verify GET /api/v1/job-cards executes with bounded queries."""
        def call_endpoint():
            return self.client.get(
                '/api/v1/job-cards',
                headers={'Authorization': f'Bearer {self.staff_token}'}
            )

        resp, count, queries = self._count_queries(call_endpoint)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(len(data['data']), 5)

        jc0 = data['data'][0]
        self.assertIn('vehicle_plate', jc0)
        self.assertIn('mechanic_name', jc0)
        self.assertIn('parts', jc0)
        self.assertIn('logs', jc0)
        self.assertEqual(len(jc0['parts']), 1)
        self.assertEqual(len(jc0['logs']), 1)

        # With eager loading, must be <= 4 queries (main + parts selectinload + logs selectinload + token/auth)
        self.assertLessEqual(count, 4, f"Query count too high: {count}. Expected <= 4.")

    def test_list_invoices_query_count_bounded(self):
        """Verify GET /api/v1/invoices executes with bounded queries."""
        def call_endpoint():
            return self.client.get(
                '/api/v1/invoices',
                headers={'Authorization': f'Bearer {self.admin_token}'}
            )

        resp, count, queries = self._count_queries(call_endpoint)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(len(data['data']), 5)

        inv0 = data['data'][0]
        self.assertIn('customer_name', inv0)
        self.assertIn('vehicle_details', inv0)
        self.assertIn('total_amount', inv0)
        self.assertEqual(inv0['total_amount'], 2360.0)

        # JWT check + count(*) + main query + items selectinload + payments selectinload <= 5 queries
        self.assertLessEqual(count, 5, f"Query count too high: {count}. Expected <= 5.")

    def test_admin_list_bookings_and_invoices_query_count_bounded(self):
        """Verify admin paginated endpoints GET /api/v1/admin/bookings and GET /api/v1/admin/invoices."""
        def call_admin_bookings():
            return self.client.get(
                '/api/v1/admin/bookings',
                headers={'Authorization': f'Bearer {self.admin_token}'}
            )

        resp_b, count_b, _ = self._count_queries(call_admin_bookings)
        self.assertEqual(resp_b.status_code, 200)
        self.assertEqual(len(resp_b.get_json()['data']), 5)
        # JWT check + Total count query + main query + selectinload services <= 4 queries
        self.assertLessEqual(count_b, 4)

        def call_admin_invoices():
            return self.client.get(
                '/api/v1/admin/invoices',
                headers={'Authorization': f'Bearer {self.admin_token}'}
            )

        resp_i, count_i, _ = self._count_queries(call_admin_invoices)
        self.assertEqual(resp_i.status_code, 200)
        self.assertEqual(len(resp_i.get_json()['data']), 5)
        # JWT check + Total count query + main query + selectinload items + selectinload payments <= 5 queries
        self.assertLessEqual(count_i, 5)

    def test_admin_dashboard_query_count_bounded_and_compatibility(self):
        """Verify GET /api/v1/admin/dashboard uses grouped SQL aggregations with bounded queries."""
        def call_dashboard():
            return self.client.get(
                '/api/v1/admin/dashboard',
                headers={'Authorization': f'Bearer {self.admin_token}'}
            )

        resp, count, queries = self._count_queries(call_dashboard)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        metrics = data['metrics']

        # Verify key metric accuracy and types
        self.assertEqual(metrics['total_customers'], 1)
        self.assertEqual(metrics['total_staff'], 2)  # admin + staff
        self.assertEqual(metrics['total_vehicles'], 5)
        self.assertEqual(metrics['total_bookings'], 5)
        self.assertEqual(metrics['confirmed_bookings'], 5)
        self.assertEqual(metrics['pending_bookings'], 0)
        self.assertEqual(metrics['active_job_cards'], 5)
        self.assertEqual(metrics['total_invoices'], 5)
        self.assertIn('total_revenue', metrics)
        self.assertIn('realized_payment_revenue', metrics)
        self.assertEqual(metrics['currency'], 'INR')

        # Verify list elements
        self.assertIn('recent_bookings', data)
        self.assertIn('recent_users', data)
        self.assertIn('category_distribution', data)
        self.assertEqual(len(data['category_distribution']), 1)
        self.assertEqual(data['category_distribution'][0]['services_count'], 2)

        # Before optimization, admin dashboard executed 36+ queries.
        # With grouped SQL aggregations, count is bounded <= 15 queries.
        self.assertLessEqual(count, 15, f"Admin dashboard queries too high: {count}. Expected <= 15.")

    def test_workshop_dashboard_query_count_bounded_and_compatibility(self):
        """Verify GET /api/v1/workshop/dashboard uses grouped SQL aggregations with bounded queries."""
        def call_dashboard():
            return self.client.get(
                '/api/v1/workshop/dashboard',
                headers={'Authorization': f'Bearer {self.staff_token}'}
            )

        resp, count, queries = self._count_queries(call_dashboard)
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])

        stats = data['stats']
        self.assertEqual(stats['confirmed_bookings'], 5)
        self.assertEqual(stats['active_jobs'], 5)
        self.assertEqual(stats['total_vehicles'], 5)

        self.assertIn('slot_utilization', data)
        self.assertEqual(len(data['slot_utilization']), 4)
        for s in data['slot_utilization']:
            self.assertIn('slot', s)
            self.assertIn('capacity', s)
            self.assertIn('booked', s)
            self.assertIn('available', s)
            self.assertIn('percentage', s)

        # Verify activity logs and appointments lists exist
        self.assertIn('recent_activity', data)
        self.assertIn('upcoming_appointments', data)
        self.assertIn('active_job_cards', data)

        # Before optimization, workshop dashboard executed 24-32 queries.
        # With grouped SQL aggregations, count is bounded <= 14 queries.
        self.assertLessEqual(count, 14, f"Workshop dashboard queries too high: {count}. Expected <= 14.")


if __name__ == '__main__':
    unittest.main()
