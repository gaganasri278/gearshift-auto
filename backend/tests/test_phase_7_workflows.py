import unittest
import json
from decimal import Decimal
from datetime import date, timedelta
from app import create_app
from app.extensions import db
from app.models import (
    User, Vehicle, ServiceCategory, Service, Booking, BookingService, 
    JobCard, JobCardPart, Invoice, Notification
)


class Phase7WorkflowsTestCase(unittest.TestCase):
    """Exhaustive test suite for Phase 7 implementation modules."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()
        db.create_all()

        # Seed Users
        self.admin = self.create_user('admin@gearshift.com', 'AdminPass123', 'Workshop Admin', '+91-98765-00001', 'admin')
        self.staff = self.create_user('staff@gearshift.com', 'StaffPass123', 'Staff Mechanic', '+91-98765-00002', 'staff')
        self.cust1 = self.create_user('cust1@example.com', 'CustPass123', 'Customer One', '+91-98765-11111', 'customer')
        self.cust2 = self.create_user('cust2@example.com', 'CustPass123', 'Customer Two', '+91-98765-22222', 'customer')

        self.cust1_token = self.get_token('cust1@example.com', 'CustPass123')
        self.cust2_token = self.get_token('cust2@example.com', 'CustPass123')
        self.staff_token = self.get_token('staff@gearshift.com', 'StaffPass123')
        self.admin_token = self.get_token('admin@gearshift.com', 'AdminPass123')

        # Seed Vehicle
        self.veh1 = Vehicle(
            user_id=self.cust1.id,
            license_plate='KA-01-AB-1234',
            make='Hyundai',
            model='Creta',
            year=2022,
            current_mileage=32000
        )
        db.session.add(self.veh1)
        db.session.commit()

        # Seed Service
        self.cat = ServiceCategory(name='General Service')
        db.session.add(self.cat)
        db.session.commit()
        self.svc = Service(category_id=self.cat.id, name='Oil Change', base_price=Decimal('1999.00'), estimated_hours=Decimal('1.0'))
        db.session.add(self.svc)
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def create_user(self, email, password, full_name, phone, role):
        u = User(email=email, full_name=full_name, phone=phone, role=role, is_active=True)
        u.set_password(password)
        db.session.add(u)
        db.session.commit()
        return u

    def get_token(self, email, password):
        resp = self.client.post('/api/v1/auth/login', json={'email': email, 'password': password})
        return resp.get_json()['data']['token']

    def auth_headers(self, token):
        return {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

    # ==========================================
    # MODULE 7.1 TESTS: PROFILE & PASSWORD
    # ==========================================

    def test_profile_update_successful(self):
        """Test 1: User can update full_name and phone with validation."""
        res = self.client.patch(
            '/api/v1/auth/profile',
            headers=self.auth_headers(self.cust1_token),
            json={'full_name': 'Vikramaditya Singh', 'phone': '+91-99887-66554'}
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()['data']['full_name'], 'Vikramaditya Singh')
        self.assertEqual(res.get_json()['data']['phone'], '+91-99887-66554')

    def test_profile_update_validation_errors(self):
        """Test 2: Short name or short phone is rejected with HTTP 400."""
        res = self.client.patch(
            '/api/v1/auth/profile',
            headers=self.auth_headers(self.cust1_token),
            json={'full_name': 'A', 'phone': '123'}
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn('details', res.get_json())

    def test_password_change_flow(self):
        """Test 3: Password change verifies current password and enforces constraints."""
        # 1. Wrong current password fails
        bad_cur = self.client.post(
            '/api/v1/auth/change-password',
            headers=self.auth_headers(self.cust1_token),
            json={'current_password': 'WrongPassword123', 'new_password': 'NewPassword123'}
        )
        self.assertEqual(bad_cur.status_code, 400)
        self.assertIn('match', bad_cur.get_json()['error'].lower())

        # 2. Too short new password fails
        too_short = self.client.post(
            '/api/v1/auth/change-password',
            headers=self.auth_headers(self.cust1_token),
            json={'current_password': 'CustPass123', 'new_password': '123'}
        )
        self.assertEqual(too_short.status_code, 400)

        # 3. Same as old password fails
        same_pass = self.client.post(
            '/api/v1/auth/change-password',
            headers=self.auth_headers(self.cust1_token),
            json={'current_password': 'CustPass123', 'new_password': 'CustPass123'}
        )
        self.assertEqual(same_pass.status_code, 400)

        # 4. Valid password change succeeds
        good = self.client.post(
            '/api/v1/auth/change-password',
            headers=self.auth_headers(self.cust1_token),
            json={'current_password': 'CustPass123', 'new_password': 'BrandNewPassword123'}
        )
        self.assertEqual(good.status_code, 200)

        # 5. Login with new password works; old password fails
        fail_old = self.client.post('/api/v1/auth/login', json={'email': 'cust1@example.com', 'password': 'CustPass123'})
        self.assertEqual(fail_old.status_code, 401)
        succ_new = self.client.post('/api/v1/auth/login', json={'email': 'cust1@example.com', 'password': 'BrandNewPassword123'})
        self.assertEqual(succ_new.status_code, 200)

    # ==========================================
    # MODULE 7.2 TESTS: VEHICLE SERVICE HISTORY
    # ==========================================

    def test_vehicle_service_history_ownership_and_aggregation(self):
        """Test 4: Vehicle service history compiles completed jobs and enforces ownership."""
        # Create completed booking, job card, and invoice
        booking = Booking(
            booking_number='BK-HIST-01',
            user_id=self.cust1.id,
            vehicle_id=self.veh1.id,
            scheduled_date=date.today(),
            scheduled_slot='09:00 - 11:00',
            status='completed'
        )
        db.session.add(booking)
        db.session.commit()

        bs = BookingService(booking_id=booking.id, service_id=self.svc.id, price_at_booking=self.svc.base_price)
        db.session.add(bs)

        jc = JobCard(
            job_card_number='JC-HIST-01',
            booking_id=booking.id,
            vehicle_id=self.veh1.id,
            mechanic_id=self.staff.id,
            status='completed',
            odometer_reading_in=32050,
            labour_charge=Decimal('500.00'),
            labour_description='Filter replacement labour'
        )
        db.session.add(jc)
        db.session.commit()

        part = JobCardPart(job_card_id=jc.id, part_name='Synthetic Oil', quantity=1, unit_price=Decimal('1200.00'), total_price=Decimal('1200.00'))
        db.session.add(part)

        inv = Invoice(
            invoice_number='INV-HIST-01',
            job_card_id=jc.id,
            customer_id=self.cust1.id,
            subtotal=Decimal('3699.00'),
            total_amount=Decimal('4364.82'),
            status='issued',
            payment_status='paid'
        )
        db.session.add(inv)
        db.session.commit()

        # Customer 1 can query history
        c1_res = self.client.get(f'/api/v1/vehicles/{self.veh1.id}/service-history', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(c1_res.status_code, 200)
        data = c1_res.get_json()['data']
        self.assertEqual(data['total_services_completed'], 1)
        self.assertEqual(len(data['history']), 1)
        self.assertEqual(data['history'][0]['job_card_number'], 'JC-HIST-01')
        self.assertEqual(data['history'][0]['parts'][0]['part_name'], 'Synthetic Oil')

        # Customer 2 is forbidden (HTTP 403)
        c2_res = self.client.get(f'/api/v1/vehicles/{self.veh1.id}/service-history', headers=self.auth_headers(self.cust2_token))
        self.assertEqual(c2_res.status_code, 403)

        # Staff can inspect vehicle history for workshop check-in
        staff_res = self.client.get(f'/api/v1/vehicles/{self.veh1.id}/service-history', headers=self.auth_headers(self.staff_token))
        self.assertEqual(staff_res.status_code, 200)

    # ==========================================
    # MODULE 7.3 TESTS: IN-APP NOTIFICATIONS
    # ==========================================

    def test_notification_dispatch_and_ownership(self):
        """Test 5: Notification triggers, unread counters, and mark-as-read."""
        # Booking created -> Staff accepts booking -> notification triggered for Customer 1
        booking = Booking(
            booking_number='BK-NOTIF-01',
            user_id=self.cust1.id,
            vehicle_id=self.veh1.id,
            scheduled_date=date.today() + timedelta(days=2),
            scheduled_slot='11:00 - 13:00',
            status='pending'
        )
        db.session.add(booking)
        db.session.commit()

        # Accept booking
        acc_resp = self.client.patch(f'/api/v1/bookings/{booking.id}/accept', headers=self.auth_headers(self.staff_token))
        self.assertEqual(acc_resp.status_code, 200)

        # Customer 1 lists notifications
        c1_notifs = self.client.get('/api/v1/notifications', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(c1_notifs.status_code, 200)
        notif_list = c1_notifs.get_json()['data']
        self.assertGreaterEqual(len(notif_list), 1)
        self.assertEqual(c1_notifs.get_json()['unread_count'], 1)
        self.assertIn('Confirmed', notif_list[0]['title'])

        notif_id = notif_list[0]['id']

        # Customer 2 cannot mark Customer 1's notification as read (HTTP 403)
        c2_mark = self.client.patch(f'/api/v1/notifications/{notif_id}/read', headers=self.auth_headers(self.cust2_token))
        self.assertEqual(c2_mark.status_code, 403)

        # Customer 1 marks as read
        c1_mark = self.client.patch(f'/api/v1/notifications/{notif_id}/read', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(c1_mark.status_code, 200)
        self.assertTrue(c1_mark.get_json()['data']['is_read'])

        # Mark all read
        mark_all = self.client.post('/api/v1/notifications/mark-all-read', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(mark_all.status_code, 200)
        unread_check = self.client.get('/api/v1/notifications', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(unread_check.get_json()['unread_count'], 0)

    # ==========================================
    # MODULE 7.4 TESTS: WORKFLOW LINKAGE & POLISH
    # ==========================================

    def test_cancellation_reason_persistence(self):
        """Test 6: Customer booking cancellation persists cancellation reason."""
        booking = Booking(
            booking_number='BK-CANCEL-01',
            user_id=self.cust1.id,
            vehicle_id=self.veh1.id,
            scheduled_date=date.today() + timedelta(days=3),
            scheduled_slot='14:00 - 16:00',
            status='pending'
        )
        db.session.add(booking)
        db.session.commit()

        cancel_res = self.client.patch(
            f'/api/v1/bookings/{booking.id}/cancel',
            headers=self.auth_headers(self.cust1_token),
            json={'cancellation_reason': 'Travelling out of town for business.'}
        )
        self.assertEqual(cancel_res.status_code, 200)
        self.assertEqual(cancel_res.get_json()['data']['status'], 'cancelled')
        self.assertEqual(cancel_res.get_json()['data']['cancellation_reason'], 'Travelling out of town for business.')

    def test_workshop_dashboard_slot_utilization(self):
        """Test 7: Staff dashboard returns computed slot & bay utilization based on capacity."""
        dash_res = self.client.get('/api/v1/workshop/dashboard', headers=self.auth_headers(self.staff_token))
        self.assertEqual(dash_res.status_code, 200)
        data = dash_res.get_json()
        self.assertIn('slot_utilization', data)
        self.assertEqual(len(data['slot_utilization']), 4)
        for slot in data['slot_utilization']:
            self.assertIn('slot', slot)
            self.assertIn('capacity', slot)
            self.assertIn('booked', slot)
            self.assertIn('available', slot)
            self.assertIn('percentage', slot)


if __name__ == '__main__':
    unittest.main()
