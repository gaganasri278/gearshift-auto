import unittest
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from app import create_app
from app.extensions import db
from app.models import User, Vehicle, ServiceCategory, Service, Booking, BookingService, JobCard, JobCardPart, JobCardLog


class AdminModuleTestCase(unittest.TestCase):
    """Integration & Unit tests for Administrator Module (Phase 5)."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()

        db.create_all()

        # 1. Seed Service Catalog
        self.cat = ServiceCategory(name='Periodic Maintenance', description='Standard periodic service packages')
        db.session.add(self.cat)
        db.session.commit()

        self.service = Service(
            category_id=self.cat.id,
            name='Basic General Service',
            description='Essential inspection and fluid top-up',
            base_price=Decimal('1499.00'),
            estimated_hours=Decimal('2.0'),
            is_active=True
        )
        db.session.add(self.service)
        db.session.commit()

        # 2. Seed Users across roles
        self.admin = self.create_user('admin@gearshift.com', 'AdminPass123', 'Workshop Admin', '+91-98765-00001', 'admin')
        self.staff = self.create_user('staff@gearshift.com', 'StaffPass123', 'Workshop Lead', '+91-98765-00002', 'staff')
        self.customer1 = self.create_user('customer1@example.com', 'CustPass123', 'Aarav Patel', '+91-98765-11111', 'customer')
        self.customer2 = self.create_user('customer2@example.com', 'CustPass123', 'Diya Sharma', '+91-98765-22222', 'customer')

        # 3. Retrieve JWT tokens
        self.admin_token = self.get_token('admin@gearshift.com', 'AdminPass123')
        self.staff_token = self.get_token('staff@gearshift.com', 'StaffPass123')
        self.cust1_token = self.get_token('customer1@example.com', 'CustPass123')

        # 4. Seed Vehicle and Booking
        self.vehicle1 = Vehicle(
            user_id=self.customer1.id,
            license_plate='KA-01-AB-1234',
            make='Hyundai',
            model='Creta',
            year=2022,
            current_mileage=18000
        )
        db.session.add(self.vehicle1)
        db.session.commit()

        self.booking1 = Booking(
            booking_number='BK-TEST-0001',
            user_id=self.customer1.id,
            vehicle_id=self.vehicle1.id,
            scheduled_date=date.today() + timedelta(days=1),
            scheduled_slot='09:00 - 11:00',
            status='pending',
            customer_notes='Oil check'
        )
        db.session.add(self.booking1)
        db.session.commit()

        bs = BookingService(
            booking_id=self.booking1.id,
            service_id=self.service.id,
            price_at_booking=Decimal('1499.00')
        )
        db.session.add(bs)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def create_user(self, email, password, full_name, phone, role):
        user = User(email=email, full_name=full_name, phone=phone, role=role, is_active=True)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        return user

    def get_token(self, email, password):
        resp = self.client.post('/api/v1/auth/login', json={'email': email, 'password': password})
        return resp.get_json()['data']['token']

    def auth_headers(self, token):
        return {'Authorization': f'Bearer {token}'}

    # =========================================================================
    # RBAC & PERMISSION CHECKS
    # =========================================================================

    def test_customer_cannot_access_admin_dashboard_or_endpoints(self):
        """Test 1: Customer role is denied access (HTTP 403) to all admin endpoints."""
        endpoints = [
            '/api/v1/admin/dashboard',
            '/api/v1/admin/customers',
            f'/api/v1/admin/customers/{self.customer1.id}',
            '/api/v1/admin/staff',
            '/api/v1/admin/categories',
            '/api/v1/admin/services',
            '/api/v1/admin/bookings'
        ]
        for ep in endpoints:
            resp = self.client.get(ep, headers=self.auth_headers(self.cust1_token))
            self.assertEqual(resp.status_code, 403, f"Customer should be forbidden from {ep}")

    def test_staff_cannot_access_admin_endpoints(self):
        """Test 2: Workshop Staff role is denied access (HTTP 403) to administrative operations."""
        endpoints = [
            '/api/v1/admin/dashboard',
            '/api/v1/admin/customers',
            '/api/v1/admin/staff',
            '/api/v1/admin/categories',
            '/api/v1/admin/services',
            '/api/v1/admin/bookings'
        ]
        for ep in endpoints:
            resp = self.client.get(ep, headers=self.auth_headers(self.staff_token))
            self.assertEqual(resp.status_code, 403, f"Staff should be forbidden from {ep}")

    def test_unauthenticated_request_rejected(self):
        """Test 3: Unauthenticated request receives HTTP 401."""
        resp = self.client.get('/api/v1/admin/dashboard')
        self.assertEqual(resp.status_code, 401)

    # =========================================================================
    # ADMIN DASHBOARD & METRICS
    # =========================================================================

    def test_admin_dashboard_metrics(self):
        """Test 4: Administrator retrieves live aggregated operational statistics and revenue."""
        resp = self.client.get('/api/v1/admin/dashboard', headers=self.auth_headers(self.admin_token))
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        metrics = data['metrics']
        self.assertEqual(metrics['total_customers'], 2)
        self.assertEqual(metrics['total_staff'], 2)
        self.assertEqual(metrics['total_vehicles'], 1)
        self.assertEqual(metrics['total_bookings'], 1)
        self.assertEqual(metrics['pending_bookings'], 1)
        self.assertEqual(metrics['currency'], 'INR')
        self.assertEqual(metrics['currency_symbol'], '₹')
        self.assertIn('recent_bookings', data)

    # =========================================================================
    # CUSTOMER MANAGEMENT
    # =========================================================================

    def test_admin_customer_listing_and_filtering(self):
        """Test 5: Administrator lists, searches, and filters customer accounts with pagination."""
        resp = self.client.get('/api/v1/admin/customers?search=Aarav', headers=self.auth_headers(self.admin_token))
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(len(data['data']), 1)
        self.assertEqual(data['data'][0]['full_name'], 'Aarav Patel')
        self.assertEqual(data['data'][0]['vehicles_count'], 1)
        self.assertEqual(data['data'][0]['bookings_count'], 1)

    def test_admin_customer_details_and_status_toggle(self):
        """Test 6: Administrator retrieves customer profile and toggles active status."""
        # Get details
        resp = self.client.get(f'/api/v1/admin/customers/{self.customer1.id}', headers=self.auth_headers(self.admin_token))
        self.assertEqual(resp.status_code, 200)
        cust_data = resp.get_json()['data']
        self.assertEqual(len(cust_data['vehicles']), 1)
        self.assertEqual(len(cust_data['bookings']), 1)

        # Suspend customer
        resp = self.client.patch(
            f'/api/v1/admin/customers/{self.customer1.id}/status',
            json={'is_active': False},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(resp.status_code, 200)
        self.assertFalse(resp.get_json()['data']['is_active'])

        # Verify suspended customer cannot log in
        login_resp = self.client.post('/api/v1/auth/login', json={'email': 'customer1@example.com', 'password': 'CustPass123'})
        self.assertEqual(login_resp.status_code, 403)

    # =========================================================================
    # STAFF & MECHANIC MANAGEMENT
    # =========================================================================

    def test_admin_staff_management_lifecycle(self):
        """Test 7: Administrator provisions, updates, and manages staff accounts."""
        # 1. Create new staff member
        payload = {
            'email': 'tech3@gearshift.com',
            'full_name': 'Vikram Singh',
            'phone': '+91-98765-33333',
            'password': 'StaffPass456',
            'role': 'staff'
        }
        resp = self.client.post('/api/v1/admin/staff', json=payload, headers=self.auth_headers(self.admin_token))
        self.assertEqual(resp.status_code, 201)
        new_staff_id = resp.get_json()['data']['id']

        # 2. Update staff member details and promote to admin
        update_payload = {
            'full_name': 'Vikram S. Senior Tech',
            'phone': '+91-98765-44444',
            'role': 'admin'
        }
        resp = self.client.put(f'/api/v1/admin/staff/{new_staff_id}', json=update_payload, headers=self.auth_headers(self.admin_token))
        self.assertEqual(resp.status_code, 200)
        updated = resp.get_json()['data']
        self.assertEqual(updated['full_name'], 'Vikram S. Senior Tech')
        self.assertEqual(updated['role'], 'admin')

        # 3. Prevent self-demotion or self-deactivation
        self_demote_resp = self.client.put(
            f'/api/v1/admin/staff/{self.admin.id}',
            json={'role': 'staff'},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(self_demote_resp.status_code, 400)

    # =========================================================================
    # SERVICE CATALOG & PRICING
    # =========================================================================

    def test_admin_catalog_and_pricing_management(self):
        """Test 8: Administrator adds and updates categories and service pricing in INR."""
        # 1. Create new Category
        cat_payload = {
            'name': 'Brake Services & Safety',
            'description': 'Brake pad replacement and hydraulic bleeding',
            'icon_name': 'ShieldCheck',
            'is_active': True
        }
        cat_resp = self.client.post('/api/v1/admin/categories', json=cat_payload, headers=self.auth_headers(self.admin_token))
        self.assertEqual(cat_resp.status_code, 201)
        cat_id = cat_resp.get_json()['data']['id']

        # 2. Create Service with INR price
        srv_payload = {
            'category_id': cat_id,
            'name': 'Front Brake Pad Replacement',
            'description': 'OEM ceramic brake pad replacement',
            'base_price': 2499.00,
            'estimated_hours': 1.5,
            'is_active': True
        }
        srv_resp = self.client.post('/api/v1/admin/services', json=srv_payload, headers=self.auth_headers(self.admin_token))
        self.assertEqual(srv_resp.status_code, 201)
        srv_id = srv_resp.get_json()['data']['id']
        self.assertEqual(srv_resp.get_json()['data']['base_price'], 2499.00)

        # 3. Update service pricing
        update_resp = self.client.put(
            f'/api/v1/admin/services/{srv_id}',
            json={'base_price': 2799.00, 'name': 'Premium Ceramic Brake Pad Replacement'},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(update_resp.status_code, 200)
        self.assertEqual(update_resp.get_json()['data']['base_price'], 2799.00)

        # 4. Negative price rejection
        neg_resp = self.client.put(
            f'/api/v1/admin/services/{srv_id}',
            json={'base_price': -500.00},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(neg_resp.status_code, 400)

    # =========================================================================
    # WORKSHOP-WIDE BOOKINGS
    # =========================================================================

    def test_admin_booking_management_and_status_override(self):
        """Test 9: Administrator searches bookings and overrides status."""
        # 1. List bookings
        resp = self.client.get('/api/v1/admin/bookings?status=pending', headers=self.auth_headers(self.admin_token))
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertGreaterEqual(len(data['data']), 1)
        booking_id = data['data'][0]['id']

        # 2. Accept booking
        accept_resp = self.client.patch(
            f'/api/v1/admin/bookings/{booking_id}/status',
            json={'status': 'confirmed'},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(accept_resp.status_code, 200)
        self.assertEqual(accept_resp.get_json()['data']['status'], 'confirmed')

        # 3. Reject with mandatory reason
        reject_fail = self.client.patch(
            f'/api/v1/admin/bookings/{booking_id}/status',
            json={'status': 'rejected', 'reason': ''},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(reject_fail.status_code, 400)

        reject_success = self.client.patch(
            f'/api/v1/admin/bookings/{booking_id}/status',
            json={'status': 'rejected', 'reason': 'Slot capacity exceeded by offline fleet intake'},
            headers=self.auth_headers(self.admin_token)
        )
        self.assertEqual(reject_success.status_code, 200)
        self.assertEqual(reject_success.get_json()['data']['status'], 'rejected')


if __name__ == '__main__':
    unittest.main()
