import unittest
import json
from datetime import date, datetime, timezone
from decimal import Decimal
from app import create_app
from app.extensions import db
from app.models import (
    User, Vehicle, ServiceCategory, Service,
    Booking, BookingService, JobCard, JobCardPart,
    JobCardLog, Invoice, InvoiceItem
)
from app.utils.auth import check_resource_ownership


class BaseTestCase(unittest.TestCase):
    """Base test case initializing an isolated in-memory test database."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()

        # Build schema in isolated in-memory database
        db.create_all()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def create_user(self, email, password, full_name, phone, role='customer'):
        """Helper to create a user in test database."""
        user = User(
            email=email.lower(),
            full_name=full_name,
            phone=phone,
            role=role,
            is_active=True
        )
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        return user

    def login_and_get_token(self, email, password):
        """Helper to obtain JWT access token."""
        resp = self.client.post('/api/v1/auth/login', json={
            'email': email,
            'password': password
        })
        data = resp.get_json()
        return data['data']['token']


class AuthAndRBACUnitTest(BaseTestCase):
    """Unit and Integration tests for Authentication and Role-Based Access Control."""

    def test_customer_registration(self):
        """Test 1: Public customer registration creates customer account and issues JWT."""
        payload = {
            'full_name': 'Sarah Connor',
            'email': 'sarah@example.com',
            'phone': '+1-555-0101',
            'password': 'Password123'
        }
        resp = self.client.post('/api/v1/auth/register', json=payload)
        self.assertEqual(resp.status_code, 201)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertIn('token', data['data'])
        self.assertEqual(data['data']['user']['email'], 'sarah@example.com')
        self.assertEqual(data['data']['user']['role'], 'customer')
        # Ensure password_hash is NEVER returned
        self.assertNotIn('password_hash', data['data']['user'])
        self.assertNotIn('password', data['data']['user'])

    def test_public_registration_cannot_escalate_role(self):
        """Test 2: Public registration ignores role overrides and enforces 'customer'."""
        payload = {
            'full_name': 'Hacker Bob',
            'email': 'bob@example.com',
            'phone': '+1-555-0102',
            'password': 'Password123',
            'role': 'admin' # Attempted privilege escalation
        }
        resp = self.client.post('/api/v1/auth/register', json=payload)
        self.assertEqual(resp.status_code, 201)
        data = resp.get_json()
        self.assertEqual(data['data']['user']['role'], 'customer') # Enforced customer role

    def test_duplicate_email_rejection(self):
        """Test 3: Duplicate email registration is rejected with HTTP 409."""
        self.create_user('alice@example.com', 'Pass123', 'Alice Smith', '+1-555-0103')
        payload = {
            'full_name': 'Alice Copy',
            'email': 'alice@example.com',
            'phone': '+1-555-0104',
            'password': 'Password456'
        }
        resp = self.client.post('/api/v1/auth/register', json=payload)
        self.assertEqual(resp.status_code, 409)
        data = resp.get_json()
        self.assertFalse(data['success'])
        self.assertIn('already registered', data['error'])

    def test_login_valid_credentials(self):
        """Test 4: Login with valid credentials succeeds and returns JWT."""
        self.create_user('john@example.com', 'SecurePass1', 'John Doe', '+1-555-0105')
        resp = self.client.post('/api/v1/auth/login', json={
            'email': 'john@example.com',
            'password': 'SecurePass1'
        })
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertIn('token', data['data'])
        self.assertEqual(data['data']['user']['email'], 'john@example.com')

    def test_login_invalid_credentials(self):
        """Test 5: Login with wrong password or nonexistent email returns HTTP 401."""
        self.create_user('john@example.com', 'SecurePass1', 'John Doe', '+1-555-0105')
        # Wrong password
        resp = self.client.post('/api/v1/auth/login', json={
            'email': 'john@example.com',
            'password': 'WrongPassword'
        })
        self.assertEqual(resp.status_code, 401)
        # Nonexistent email
        resp2 = self.client.post('/api/v1/auth/login', json={
            'email': 'nobody@example.com',
            'password': 'SecurePass1'
        })
        self.assertEqual(resp2.status_code, 401)

    def test_jwt_authentication_me_endpoint(self):
        """Test 6: Valid JWT Bearer token grants access to /api/v1/auth/me."""
        self.create_user('maya@example.com', 'MayaSecret', 'Maya Lin', '+1-555-0106')
        token = self.login_and_get_token('maya@example.com', 'MayaSecret')

        resp = self.client.get('/api/v1/auth/me', headers={
            'Authorization': f'Bearer {token}'
        })
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data['data']['email'], 'maya@example.com')

    def test_unauthenticated_request_rejected(self):
        """Test 7: Missing JWT token returns HTTP 401."""
        resp = self.client.get('/api/v1/auth/me')
        self.assertEqual(resp.status_code, 401)
        data = resp.get_json()
        self.assertFalse(data['success'])

    def test_invalid_token_rejected(self):
        """Test 8: Invalid or forged JWT token returns HTTP 401."""
        resp = self.client.get('/api/v1/auth/me', headers={
            'Authorization': 'Bearer forged.invalid.token'
        })
        self.assertEqual(resp.status_code, 401)

    def test_customer_cannot_access_admin_staff_endpoints(self):
        """Test 9: Customer attempting to create staff receives HTTP 403 Forbidden."""
        self.create_user('cust@example.com', 'CustPass1', 'Customer One', '+1-555-0107', role='customer')
        cust_token = self.login_and_get_token('cust@example.com', 'CustPass1')

        resp = self.client.post('/api/v1/auth/staff', headers={
            'Authorization': f'Bearer {cust_token}'
        }, json={
            'email': 'newstaff@example.com',
            'password': 'StaffPass1',
            'full_name': 'New Staff',
            'phone': '+1-555-0108'
        })
        self.assertEqual(resp.status_code, 403)
        data = resp.get_json()
        self.assertFalse(data['success'])

    def test_staff_cannot_access_admin_only_endpoints(self):
        """Test 10: Workshop staff attempting to create other staff receives HTTP 403."""
        self.create_user('staff@example.com', 'StaffPass1', 'Mechanic Mike', '+1-555-0109', role='staff')
        staff_token = self.login_and_get_token('staff@example.com', 'StaffPass1')

        resp = self.client.post('/api/v1/auth/staff', headers={
            'Authorization': f'Bearer {staff_token}'
        }, json={
            'email': 'newstaff2@example.com',
            'password': 'StaffPass2',
            'full_name': 'Staff Two',
            'phone': '+1-555-0110'
        })
        self.assertEqual(resp.status_code, 403)

    def test_admin_permissions_create_staff(self):
        """Test 11: Administrator successfully provisions workshop staff."""
        self.create_user('admin@example.com', 'AdminPass1', 'Super Admin', '+1-555-0111', role='admin')
        admin_token = self.login_and_get_token('admin@example.com', 'AdminPass1')

        resp = self.client.post('/api/v1/auth/staff', headers={
            'Authorization': f'Bearer {admin_token}'
        }, json={
            'email': 'mechanic@example.com',
            'password': 'MechanicPass1',
            'full_name': 'Chief Mechanic Alex',
            'phone': '+1-555-0112',
            'role': 'staff'
        })
        self.assertEqual(resp.status_code, 201)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(data['data']['role'], 'staff')
        self.assertEqual(data['data']['email'], 'mechanic@example.com')

    def test_resource_ownership_enforcement(self):
        """Test 12: Resource ownership check allows owners and admin/staff, rejects other customers."""
        cust1 = self.create_user('cust1@example.com', 'Pass1', 'Cust One', '+1-555-0113', role='customer')
        cust2 = self.create_user('cust2@example.com', 'Pass2', 'Cust Two', '+1-555-0114', role='customer')
        admin = self.create_user('admin2@example.com', 'Pass3', 'Admin', '+1-555-0115', role='admin')

        # Test within app and request context for JWT
        token_cust1 = self.login_and_get_token('cust1@example.com', 'Pass1')
        token_cust2 = self.login_and_get_token('cust2@example.com', 'Pass2')
        token_admin = self.login_and_get_token('admin2@example.com', 'Pass3')

        # Request using cust1 token to access cust1 resource (allowed)
        with self.app.test_request_context(headers={'Authorization': f'Bearer {token_cust1}'}):
            allowed, uid, role = check_resource_ownership(cust1.id)
            self.assertTrue(allowed)
            self.assertEqual(uid, cust1.id)

        # Request using cust2 token to access cust1 resource (denied)
        with self.app.test_request_context(headers={'Authorization': f'Bearer {token_cust2}'}):
            allowed, uid, role = check_resource_ownership(cust1.id)
            self.assertFalse(allowed)

        # Request using admin token to access cust1 resource (allowed)
        with self.app.test_request_context(headers={'Authorization': f'Bearer {token_admin}'}):
            allowed, uid, role = check_resource_ownership(cust1.id)
            self.assertTrue(allowed)


class DatabaseRelationalIntegrityTest(BaseTestCase):
    """Verifies relational constraints, cascade behavior, and double-booking prevention."""

    def test_complete_relational_lifecycle_and_constraints(self):
        """Test 13: Full lifecycle through all 11 models with decimal monetary fields and cascades."""
        # 1. Create User & Vehicle
        user = self.create_user('carowner@example.com', 'Pass123', 'Car Owner', '+1-555-0200')
        vehicle = Vehicle(
            user_id=user.id,
            license_plate='ABC-1234',
            make='Toyota',
            model='Camry',
            year=2022,
            current_mileage=15000,
            fuel_type='petrol'
        )
        db.session.add(vehicle)
        db.session.commit()

        # 2. Create Service Category & Service
        cat = ServiceCategory(name='Oil Service', description='Engine maintenance')
        db.session.add(cat)
        db.session.commit()

        service = Service(
            category_id=cat.id,
            name='Synthetic Oil Change',
            base_price=Decimal('89.50'),
            estimated_hours=Decimal('1.5')
        )
        db.session.add(service)
        db.session.commit()

        # 3. Create Booking & BookingService
        booking = Booking(
            booking_number='BK-TEST-001',
            user_id=user.id,
            vehicle_id=vehicle.id,
            scheduled_date=date(2026, 12, 1),
            scheduled_slot='10:00 - 12:00',
            status='confirmed'
        )
        db.session.add(booking)
        db.session.commit()

        bs = BookingService(
            booking_id=booking.id,
            service_id=service.id,
            price_at_booking=Decimal('89.50')
        )
        db.session.add(bs)
        db.session.commit()

        # 4. Create Job Card, Parts & Timestamped Audit Log
        mechanic = self.create_user('tech@example.com', 'Pass123', 'Mechanic Dave', '+1-555-0201', role='staff')
        job_card = JobCard(
            job_card_number='JC-TEST-001',
            booking_id=booking.id,
            vehicle_id=vehicle.id,
            mechanic_id=mechanic.id,
            odometer_reading_in=15020,
            status='in_progress',
            started_at=datetime.now(timezone.utc)
        )
        db.session.add(job_card)
        db.session.commit()

        part = JobCardPart(
            job_card_id=job_card.id,
            part_name='Synthetic 5W-30 Oil Filter',
            part_number='FLT-998',
            quantity=1,
            unit_price=Decimal('15.00'),
            total_price=Decimal('15.00')
        )
        log = JobCardLog(
            job_card_id=job_card.id,
            updated_by_user_id=mechanic.id,
            stage='in_progress',
            notes='Old oil drained, filter replaced.'
        )
        db.session.add_all([part, log])
        db.session.commit()

        # 5. Create Invoice & Items
        invoice = Invoice(
            invoice_number='INV-TEST-001',
            job_card_id=job_card.id,
            customer_id=user.id,
            labor_total=Decimal('89.50'),
            parts_total=Decimal('15.00'),
            subtotal=Decimal('104.50'),
            tax_rate=Decimal('18.00'),
            tax_amount=Decimal('18.81'),
            total_amount=Decimal('123.31'),
            payment_status='unpaid'
        )
        db.session.add(invoice)
        db.session.commit()

        inv_item1 = InvoiceItem(
            invoice_id=invoice.id,
            item_type='service',
            description='Synthetic Oil Change',
            quantity=1,
            unit_price=Decimal('89.50'),
            total_price=Decimal('89.50')
        )
        inv_item2 = InvoiceItem(
            invoice_id=invoice.id,
            item_type='part',
            description='Oil Filter',
            quantity=1,
            unit_price=Decimal('15.00'),
            total_price=Decimal('15.00')
        )
        db.session.add_all([inv_item1, inv_item2])
        db.session.commit()

        # Verification of relationships
        self.assertEqual(len(job_card.parts), 1)
        self.assertEqual(len(job_card.logs), 1)
        self.assertEqual(len(invoice.items), 2)
        self.assertEqual(invoice.job_card.job_card_number, 'JC-TEST-001')
        self.assertEqual(job_card.booking.booking_number, 'BK-TEST-001')

    def test_double_booking_prevention_constraint(self):
        """Test 14: uq_vehicle_date_slot prevents double booking of same vehicle on same date/slot."""
        user = self.create_user('owner2@example.com', 'Pass1', 'Owner', '+1-555-0202')
        vehicle = Vehicle(
            user_id=user.id,
            license_plate='XYZ-9999',
            make='Honda',
            model='Civic',
            year=2021
        )
        db.session.add(vehicle)
        db.session.commit()

        # First booking succeeds
        b1 = Booking(
            booking_number='BK-FIRST',
            user_id=user.id,
            vehicle_id=vehicle.id,
            scheduled_date=date(2026, 12, 5),
            scheduled_slot='09:00 - 11:00',
            status='confirmed'
        )
        db.session.add(b1)
        db.session.commit()

        # Second booking for the SAME vehicle on the SAME date & slot must fail IntegrityError
        b2 = Booking(
            booking_number='BK-DUPLICATE',
            user_id=user.id,
            vehicle_id=vehicle.id,
            scheduled_date=date(2026, 12, 5),
            scheduled_slot='09:00 - 11:00',
            status='pending'
        )
        db.session.add(b2)
        with self.assertRaises(Exception): # IntegrityError
            db.session.commit()
        db.session.rollback()


class SecurityHardeningUnitTest(BaseTestCase):
    """
    Unit and integration tests for Password Policy hardening (>= 8 chars),
    Immediate JWT token revocation, suspended account session termination,
    and logout blocklist behavior.
    """

    def setUp(self):
        super().setUp()
        self.admin = self.create_user('admin@gearshift.com', 'AdminPassword123', 'Workshop Admin', '+91-98765-00000', 'admin')
        self.staff = self.create_user('staff@gearshift.com', 'StaffPassword123', 'Lead Mechanic', '+91-98765-11111', 'staff')
        self.cust_a = self.create_user('cust_a@gearshift.com', 'CustPassword123', 'Customer Alpha', '+91-98765-22222', 'customer')
        self.cust_b = self.create_user('cust_b@gearshift.com', 'CustPassword123', 'Customer Beta', '+91-98765-33333', 'customer')

        self.admin_token = self.login_and_get_token('admin@gearshift.com', 'AdminPassword123')
        self.staff_token = self.login_and_get_token('staff@gearshift.com', 'StaffPassword123')
        self.cust_a_token = self.login_and_get_token('cust_a@gearshift.com', 'CustPassword123')
        self.cust_b_token = self.login_and_get_token('cust_b@gearshift.com', 'CustPassword123')

    def test_registration_password_below_8_characters_rejected(self):
        """Test: Registration with password of length < 8 (e.g. 6 or 7 chars) is rejected with HTTP 400."""
        # 6 characters
        resp6 = self.client.post('/api/v1/auth/register', json={
            'full_name': 'Short Pass User',
            'email': 'short6@example.com',
            'phone': '+91-98765-44444',
            'password': 'Pass12'
        })
        self.assertEqual(resp6.status_code, 400)
        data6 = resp6.get_json()
        self.assertFalse(data6['success'])
        self.assertTrue(any('at least 8 characters' in d for d in data6.get('details', [])))

        # 7 characters
        resp7 = self.client.post('/api/v1/auth/register', json={
            'full_name': 'Short Pass User 7',
            'email': 'short7@example.com',
            'phone': '+91-98765-55555',
            'password': 'Pass123'
        })
        self.assertEqual(resp7.status_code, 400)
        data7 = resp7.get_json()
        self.assertFalse(data7['success'])
        self.assertTrue(any('at least 8 characters' in d for d in data7.get('details', [])))

    def test_registration_valid_password_accepted(self):
        """Test: Registration with password >= 8 characters succeeds with HTTP 201."""
        # Exactly 8 characters
        resp8 = self.client.post('/api/v1/auth/register', json={
            'full_name': 'Eight Char User',
            'email': 'eight@example.com',
            'phone': '+91-98765-66666',
            'password': '12345678'
        })
        self.assertEqual(resp8.status_code, 201)
        self.assertTrue(resp8.get_json()['success'])

        # Long password (> 8 chars)
        resp_long = self.client.post('/api/v1/auth/register', json={
            'full_name': 'Long Pass User',
            'email': 'long@example.com',
            'phone': '+91-98765-77777',
            'password': 'StrongSecurePassword2026!'
        })
        self.assertEqual(resp_long.status_code, 201)
        self.assertTrue(resp_long.get_json()['success'])

    def test_password_change_below_8_characters_rejected(self):
        """Test: Changing password to < 8 characters is rejected with HTTP 400."""
        resp = self.client.post(
            '/api/v1/auth/change-password',
            headers={'Authorization': f'Bearer {self.cust_a_token}'},
            json={
                'current_password': 'CustPassword123',
                'new_password': 'Short7!'
            }
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('at least 8 characters', resp.get_json()['error'])

    def test_admin_staff_creation_password_below_8_characters_rejected(self):
        """Test: Administrator provisioning staff with password < 8 characters is rejected with HTTP 400."""
        resp = self.client.post(
            '/api/v1/admin/staff',
            headers={'Authorization': f'Bearer {self.admin_token}'},
            json={
                'email': 'mechanic_new@gearshift.com',
                'full_name': 'New Mechanic',
                'phone': '+91-98765-88888',
                'password': 'short',
                'role': 'staff'
            }
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('at least 8 characters', resp.get_json()['error'])

    def test_suspended_customer_jwt_immediately_rejected(self):
        """
        Test: Administrator suspending a customer immediately prevents their
        existing JWT from accessing protected endpoints (HTTP 401).
        """
        # 1. Customer token works before suspension
        pre_resp = self.client.get(
            '/api/v1/auth/me',
            headers={'Authorization': f'Bearer {self.cust_a_token}'}
        )
        self.assertEqual(pre_resp.status_code, 200)

        # 2. Administrator suspends Customer A
        suspend_resp = self.client.patch(
            f'/api/v1/admin/customers/{self.cust_a.id}/status',
            headers={'Authorization': f'Bearer {self.admin_token}'},
            json={'is_active': False}
        )
        self.assertEqual(suspend_resp.status_code, 200)
        self.assertFalse(suspend_resp.get_json()['data']['is_active'])

        # 3. Customer A's EXISTING token is IMMEDIATELY blocked on the next request
        post_resp = self.client.get(
            '/api/v1/auth/me',
            headers={'Authorization': f'Bearer {self.cust_a_token}'}
        )
        self.assertEqual(post_resp.status_code, 401)
        self.assertIn('revoked or account is deactivated', post_resp.get_json()['error'])

    def test_suspended_staff_jwt_immediately_rejected(self):
        """
        Test: Administrator suspending a staff member immediately terminates their
        existing JWT session on protected endpoints.
        """
        # 1. Staff token works
        pre_resp = self.client.get(
            '/api/v1/auth/me',
            headers={'Authorization': f'Bearer {self.staff_token}'}
        )
        self.assertEqual(pre_resp.status_code, 200)

        # 2. Admin suspends Staff
        suspend_resp = self.client.patch(
            f'/api/v1/admin/staff/{self.staff.id}/status',
            headers={'Authorization': f'Bearer {self.admin_token}'},
            json={'is_active': False}
        )
        self.assertEqual(suspend_resp.status_code, 200)

        # 3. Staff's existing token receives HTTP 401
        post_resp = self.client.get(
            '/api/v1/auth/me',
            headers={'Authorization': f'Bearer {self.staff_token}'}
        )
        self.assertEqual(post_resp.status_code, 401)

    def test_logout_revokes_current_jwt_token(self):
        """
        Test: Calling /api/v1/auth/logout revokes the JWT token,
        subsequent requests with that token receive HTTP 401.
        """
        # 1. Verify token works
        resp1 = self.client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {self.cust_a_token}'})
        self.assertEqual(resp1.status_code, 200)

        # 2. Call logout
        logout_resp = self.client.post('/api/v1/auth/logout', headers={'Authorization': f'Bearer {self.cust_a_token}'})
        self.assertEqual(logout_resp.status_code, 200)
        self.assertTrue(logout_resp.get_json()['success'])

        # 3. Subsequent request with revoked token receives HTTP 401
        resp2 = self.client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {self.cust_a_token}'})
        self.assertEqual(resp2.status_code, 401)
        self.assertIn('revoked or account is deactivated', resp2.get_json()['error'])

    def test_token_revocation_does_not_affect_unrelated_users(self):
        """
        Test: Suspending or revoking User A's session has zero impact on User B's
        active session.
        """
        # 1. Customer A logs out
        self.client.post('/api/v1/auth/logout', headers={'Authorization': f'Bearer {self.cust_a_token}'})

        # 2. Customer A is blocked
        resp_a = self.client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {self.cust_a_token}'})
        self.assertEqual(resp_a.status_code, 401)

        # 3. Customer B's session remains fully valid and operational
        resp_b = self.client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {self.cust_b_token}'})
        self.assertEqual(resp_b.status_code, 200)
        self.assertEqual(resp_b.get_json()['data']['email'], 'cust_b@gearshift.com')

    def test_expired_token_rejected_with_401(self):
        """
        Test: Expired JWT tokens receive HTTP 401 with appropriate error description.
        """
        from datetime import timedelta
        from flask_jwt_extended import create_access_token
        # Create an already-expired token (-1 minute)
        expired_token = create_access_token(
            identity=str(self.cust_b.id),
            expires_delta=timedelta(seconds=-60),
            additional_claims={'role': 'customer'}
        )
        resp = self.client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {expired_token}'})
        self.assertEqual(resp.status_code, 401)
        self.assertIn('expired', resp.get_json()['error'].lower())

    def test_active_user_valid_session_succeeds(self):
        """
        Test: Active user with unrevoked token accesses protected resources successfully.
        """
        resp = self.client.get('/api/v1/auth/me', headers={'Authorization': f'Bearer {self.cust_b_token}'})
        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.get_json()['success'])
        self.assertEqual(resp.get_json()['data']['email'], 'cust_b@gearshift.com')


if __name__ == '__main__':
    unittest.main()
