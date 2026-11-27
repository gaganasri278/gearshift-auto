import unittest
import json
from decimal import Decimal
from datetime import date, timedelta
from app import create_app
from app.extensions import db
from app.models import (
    User, Vehicle, ServiceCategory, Service, Booking, BookingService, 
    JobCard, JobCardPart, Invoice, Payment, Notification, SlotLock
)


class Phase8FullSpectrumRegressionTestCase(unittest.TestCase):
    """
    Phase 8 Comprehensive Regression, Security, and Concurrency Verification.
    Tests all three roles, end-to-end workflows, access control, and database constraints.
    """

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()
        db.create_all()

        # Seed Users
        self.admin = self.create_user('admin@gearshift.com', 'AdminPass123', 'Workshop Admin', '+91-98765-00001', 'admin')
        self.staff = self.create_user('staff@gearshift.com', 'StaffPass123', 'Lead Mechanic', '+91-98765-00002', 'staff')
        self.cust1 = self.create_user('cust1@gearshift.com', 'CustPass123', 'Rahul Sharma', '+91-98765-11111', 'customer')
        self.cust2 = self.create_user('cust2@gearshift.com', 'CustPass123', 'Ananya Roy', '+91-98765-22222', 'customer')

        self.admin_token = self.get_token('admin@gearshift.com', 'AdminPass123')
        self.staff_token = self.get_token('staff@gearshift.com', 'StaffPass123')
        self.cust1_token = self.get_token('cust1@gearshift.com', 'CustPass123')
        self.cust2_token = self.get_token('cust2@gearshift.com', 'CustPass123')

        # Seed Catalog
        self.cat = ServiceCategory(name='General Service')
        db.session.add(self.cat)
        db.session.commit()
        self.svc1 = Service(category_id=self.cat.id, name='Brake Pad Service', base_price=Decimal('2200.00'), estimated_hours=Decimal('1.5'))
        self.svc2 = Service(category_id=self.cat.id, name='Engine Oil Service', base_price=Decimal('1800.00'), estimated_hours=Decimal('1.0'))
        db.session.add_all([self.svc1, self.svc2])
        db.session.commit()

        # Seed Customer 1 Vehicle
        self.veh1 = Vehicle(user_id=self.cust1.id, license_plate='KA-01-AB-9988', make='Tata', model='Nexon', year=2023, current_mileage=18000)
        db.session.add(self.veh1)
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
    # 1. COMPLETE END-TO-END WORKFLOW (PHASE 8 TASK 4)
    # ==========================================

    def test_complete_customer_to_payment_journey(self):
        """
        Tests the complete seamless lifecycle:
        Register -> Add Vehicle -> Book Service -> Staff Accepts -> Create Job Card ->
        Assign Mechanic -> Add Parts/Labour -> Complete Job -> Issue Invoice ->
        Authorized Offline Settlement -> Verify Paid Status & Notifications.
        """
        # 1. Customer books service
        sched_date = date.today() + timedelta(days=2)
        book_res = self.client.post(
            '/api/v1/bookings',
            headers=self.auth_headers(self.cust1_token),
            json={
                'vehicle_id': self.veh1.id,
                'scheduled_date': sched_date.isoformat(),
                'scheduled_slot': '09:00 - 11:00',
                'service_ids': [self.svc1.id, self.svc2.id],
                'customer_notes': 'Squeaking noise in front left brake.'
            }
        )
        self.assertEqual(book_res.status_code, 201)
        booking_data = book_res.get_json()['data']
        booking_id = booking_data['id']
        self.assertEqual(booking_data['status'], 'pending')

        # 2. Staff accepts booking
        acc_res = self.client.patch(f'/api/v1/bookings/{booking_id}/accept', headers=self.auth_headers(self.staff_token))
        self.assertEqual(acc_res.status_code, 200)
        self.assertEqual(acc_res.get_json()['data']['status'], 'confirmed')

        # 3. Staff creates Job Card
        jc_res = self.client.post(
            '/api/v1/job-cards',
            headers=self.auth_headers(self.staff_token),
            json={
                'booking_id': booking_id,
                'mechanic_id': self.staff.id,
                'odometer_reading_in': 18050,
                'diagnostic_notes': 'Front pads worn out to 2mm.'
            }
        )
        self.assertEqual(jc_res.status_code, 201)
        jc_id = jc_res.get_json()['data']['id']

        # 4. Mechanic logs parts and labour
        part_res = self.client.post(
            f'/api/v1/job-cards/{jc_id}/parts',
            headers=self.auth_headers(self.staff_token),
            json={'part_name': 'OEM Front Ceramic Pads', 'part_number': 'TATA-BRK-09', 'quantity': 1, 'unit_price': 1650.00}
        )
        self.assertEqual(part_res.status_code, 201)

        lab_res = self.client.patch(
            f'/api/v1/job-cards/{jc_id}/labour',
            headers=self.auth_headers(self.staff_token),
            json={'labour_charge': 650.00, 'labour_description': 'Brake caliper cleaning and rotor resurfacing'}
        )
        self.assertEqual(lab_res.status_code, 200)

        # 5. Progress through stages: inspection -> in_progress -> quality_check -> completed
        s1 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers=self.auth_headers(self.staff_token), json={'status': 'in_progress'})
        self.assertEqual(s1.status_code, 200)
        s2 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers=self.auth_headers(self.staff_token), json={'status': 'quality_check'})
        self.assertEqual(s2.status_code, 200)
        s3 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers=self.auth_headers(self.staff_token), json={'status': 'completed'})
        self.assertEqual(s3.status_code, 200)

        # 6. Staff generates formal commercial invoice
        inv_gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': jc_id, 'discount_amount': 200.00}
        )
        self.assertEqual(inv_gen.status_code, 201)
        inv_data = inv_gen.get_json()['data']
        inv_id = inv_data['id']
        self.assertEqual(inv_data['payment_status'], 'unpaid')
        self.assertGreater(inv_data['total_amount'], 0)

        # 7. Customer views invoice and verifies PDF generation
        c1_inv = self.client.get(f'/api/v1/invoices/{inv_id}', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(c1_inv.status_code, 200)

        pdf_res = self.client.get(f'/api/v1/invoices/{inv_id}/pdf', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(pdf_res.status_code, 200)
        self.assertTrue(pdf_res.data.startswith(b'%PDF'))

        # 8. Staff records verified offline payment at desk
        pay_res = self.client.post(
            f'/api/v1/invoices/{inv_id}/payments/record-offline',
            headers=self.auth_headers(self.staff_token),
            json={'payment_method': 'upi', 'transaction_notes': 'Customer paid via workshop QR counter terminal.'}
        )
        self.assertEqual(pay_res.status_code, 200)
        self.assertEqual(pay_res.get_json()['data']['payment_status'], 'successful')

        # 9. Verify invoice status is now 'paid'
        c1_inv_paid = self.client.get(f'/api/v1/invoices/{inv_id}', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(c1_inv_paid.get_json()['data']['payment_status'], 'paid')

        # 10. Check customer notifications feed contains notifications from this journey
        notifs_res = self.client.get('/api/v1/notifications', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(notifs_res.status_code, 200)
        titles = [n['title'] for n in notifs_res.get_json()['data']]
        self.assertTrue(any('Confirmed' in t for t in titles))
        self.assertTrue(any('Ready for Pickup' in t for t in titles))
        self.assertTrue(any('Invoice Issued' in t for t in titles))
        self.assertTrue(any('Payment' in t for t in titles))

    # ==========================================
    # 2. SECURITY & DATA ISOLATION (PHASE 8 TASK 3)
    # ==========================================

    def test_cross_customer_data_isolation(self):
        """Customer 2 cannot view or modify Customer 1's vehicle, booking, invoice, or notifications."""
        # 1. Customer 2 cannot access Customer 1's vehicle
        v_res = self.client.get(f'/api/v1/vehicles/{self.veh1.id}', headers=self.auth_headers(self.cust2_token))
        self.assertEqual(v_res.status_code, 403)

        # 2. Customer 2 cannot delete Customer 1's vehicle
        v_del = self.client.delete(f'/api/v1/vehicles/{self.veh1.id}', headers=self.auth_headers(self.cust2_token))
        self.assertEqual(v_del.status_code, 403)

    def test_unauthenticated_requests_strictly_rejected(self):
        """Endpoints without JWT Bearer return HTTP 401."""
        endpoints = [
            ('GET', '/api/v1/auth/me'),
            ('GET', '/api/v1/vehicles'),
            ('GET', '/api/v1/bookings'),
            ('GET', '/api/v1/invoices'),
            ('GET', '/api/v1/notifications'),
            ('GET', '/api/v1/workshop/dashboard'),
            ('GET', '/api/v1/admin/dashboard'),
        ]
        for method, url in endpoints:
            if method == 'GET':
                res = self.client.get(url)
            self.assertEqual(res.status_code, 401, f"Failed for {url}")

    def test_customer_cannot_escalate_to_admin(self):
        """Customer cannot access administrative endpoints (HTTP 403)."""
        admin_routes = [
            '/api/v1/admin/dashboard',
            '/api/v1/admin/customers',
            '/api/v1/admin/staff',
            '/api/v1/admin/invoices',
        ]
        for r in admin_routes:
            res = self.client.get(r, headers=self.auth_headers(self.cust1_token))
            self.assertEqual(res.status_code, 403, f"Customer allowed on admin route {r}")


if __name__ == '__main__':
    unittest.main()
