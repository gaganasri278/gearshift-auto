import io
import json
import unittest
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from app import create_app
from app.extensions import db
from app.models import (
    User, Vehicle, ServiceCategory, Service, Booking, BookingService, 
    JobCard, JobCardPart, JobCardLog, Invoice, InvoiceItem, Payment
)


class InvoicesAndPaymentsTestCase(unittest.TestCase):
    """Comprehensive test suite for Phase 6 Invoices & Payments."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()

        db.create_all()

        # 1. Seed Service Catalog
        self.cat = ServiceCategory(name='General Maintenance', description='Periodic service')
        db.session.add(self.cat)
        db.session.commit()

        self.service1 = Service(
            category_id=self.cat.id,
            name='Engine Oil & Filter Service',
            description='Synthetic oil change and OEM filter replacement',
            base_price=Decimal('2499.00'),
            estimated_hours=Decimal('1.5'),
            is_active=True
        )
        db.session.add(self.service1)
        db.session.commit()

        # 2. Seed Users across roles
        self.admin = self.create_user('admin@gearshift.com', 'AdminPass123', 'Workshop Admin', '+91-98765-00001', 'admin')
        self.staff = self.create_user('staff@gearshift.com', 'StaffPass123', 'Workshop Staff', '+91-98765-00002', 'staff')
        self.customer1 = self.create_user('customer1@example.com', 'CustPass123', 'Vikram Singh', '+91-98765-11111', 'customer')
        self.customer2 = self.create_user('customer2@example.com', 'CustPass123', 'Priya Rao', '+91-98765-22222', 'customer')

        # 3. Retrieve JWT tokens
        self.admin_token = self.get_token('admin@gearshift.com', 'AdminPass123')
        self.staff_token = self.get_token('staff@gearshift.com', 'StaffPass123')
        self.cust1_token = self.get_token('customer1@example.com', 'CustPass123')
        self.cust2_token = self.get_token('customer2@example.com', 'CustPass123')

        # 4. Seed Customer 1 Vehicle and Booking
        self.vehicle1 = Vehicle(
            user_id=self.customer1.id,
            license_plate='KA-01-MJ-5566',
            make='Honda',
            model='City',
            year=2021,
            current_mileage=24000
        )
        db.session.add(self.vehicle1)
        db.session.commit()

        self.booking1 = Booking(
            booking_number='BK-TEST-0001',
            user_id=self.customer1.id,
            vehicle_id=self.vehicle1.id,
            active_vehicle_id=self.vehicle1.id,
            slot_sequence=1,
            scheduled_date=date.today() + timedelta(days=1),
            scheduled_slot='09:00 - 11:00',
            status='completed'
        )
        db.session.add(self.booking1)
        db.session.commit()

        self.bs1 = BookingService(
            booking_id=self.booking1.id,
            service_id=self.service1.id,
            price_at_booking=self.service1.base_price
        )
        db.session.add(self.bs1)
        db.session.commit()

        # 5. Seed Job Card in completed status with parts and labour
        self.job_card1 = JobCard(
            job_card_number='JC-TEST-0001',
            booking_id=self.booking1.id,
            vehicle_id=self.vehicle1.id,
            mechanic_id=self.staff.id,
            status='completed',
            odometer_reading_in=24050,
            labour_charge=Decimal('850.00'),
            labour_description='Standard periodic inspection & oil replacement labour'
        )
        db.session.add(self.job_card1)
        db.session.commit()

        self.part1 = JobCardPart(
            job_card_id=self.job_card1.id,
            part_name='Synthetic Engine Oil 5W-30 (3.5L)',
            part_number='OIL-SYN-5W30',
            quantity=1,
            unit_price=Decimal('1850.00'),
            total_price=Decimal('1850.00')
        )
        self.part2 = JobCardPart(
            job_card_id=self.job_card1.id,
            part_name='Engine Oil Filter',
            part_number='FLT-ENG-09',
            quantity=1,
            unit_price=Decimal('350.00'),
            total_price=Decimal('350.00')
        )
        db.session.add_all([self.part1, self.part2])
        db.session.commit()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def create_user(self, email, password, full_name, phone, role):
        user = User(email=email, full_name=full_name, phone=phone, role=role)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        return user

    def get_token(self, email, password):
        resp = self.client.post('/api/v1/auth/login', json={'email': email, 'password': password})
        return resp.get_json()['data']['token']

    def auth_headers(self, token):
        return {'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}

    # ========================================================
    # TEST CASES
    # ========================================================

    def test_invoice_preview_and_generation_from_completed_job_card(self):
        """Test 1: Staff previews draft charges and generates commercial invoice with Decimal accuracy."""
        # 1. Preview charges
        prev_resp = self.client.get(
            f'/api/v1/invoices/preview/{self.job_card1.id}',
            headers=self.auth_headers(self.staff_token)
        )
        self.assertEqual(prev_resp.status_code, 200)
        pdata = prev_resp.get_json()['data']
        self.assertEqual(pdata['services_total'], 2499.00)
        self.assertEqual(pdata['parts_total'], 2200.00) # 1850 + 350
        self.assertEqual(pdata['labor_total'], 850.00)
        expected_subtotal = 2499.00 + 2200.00 + 850.00 # 5549.00
        self.assertEqual(pdata['subtotal'], expected_subtotal)
        expected_tax = round(5549.00 * 0.18, 2) # 998.82
        self.assertEqual(pdata['tax_amount'], expected_tax)
        self.assertEqual(pdata['total_amount'], expected_subtotal + expected_tax)

        # 2. Generate invoice with optional discount
        gen_resp = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={
                'job_card_id': self.job_card1.id,
                'discount_amount': 200.00,
                'notes': 'Preferred customer discount of ₹200 applied.'
            }
        )
        self.assertEqual(gen_resp.status_code, 201)
        inv = gen_resp.get_json()['data']
        self.assertTrue(inv['invoice_number'].startswith('INV-'))
        self.assertEqual(inv['subtotal'], 5549.00)
        self.assertEqual(inv['discount_amount'], 200.00)
        taxable_subtotal = 5549.00 - 200.00 # 5349.00
        expected_gst = round(5349.00 * 0.18, 2) # 962.82
        self.assertEqual(inv['tax_amount'], expected_gst)
        self.assertEqual(inv['total_amount'], taxable_subtotal + expected_gst)
        self.assertEqual(inv['payment_status'], 'unpaid')
        self.assertEqual(inv['status'], 'issued')
        self.assertEqual(len(inv['items']), 4) # 1 service + 2 parts + 1 labour

    def test_duplicate_invoice_prevention(self):
        """Test 2: System rejects generating duplicate invoices for the same completed job card."""
        # First generation succeeds
        resp1 = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        self.assertEqual(resp1.status_code, 201)

        # Duplicate attempt fails with HTTP 409 Conflict
        resp2 = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        self.assertEqual(resp2.status_code, 409)
        self.assertIn('already exists', resp2.get_json()['error'])

    def test_cannot_generate_invoice_for_incomplete_job_card(self):
        """Test 3: Reject invoice generation for job cards not yet marked as 'completed'."""
        self.job_card1.status = 'in_progress'
        db.session.commit()

        resp = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        self.assertEqual(resp.status_code, 400)
        self.assertIn('must be \'completed\'', resp.get_json()['error'])

    def test_decimal_validation_invalid_discounts_and_taxes(self):
        """Test 4: Strict validation rejects negative discounts or discounts exceeding subtotal."""
        # Negative discount
        neg_resp = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id, 'discount_amount': -50.0}
        )
        self.assertEqual(neg_resp.status_code, 400)

        # Exorbitant discount exceeding subtotal
        excess_resp = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id, 'discount_amount': 99999.0}
        )
        self.assertEqual(excess_resp.status_code, 400)

        # Invalid tax rate (>100)
        tax_resp = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id, 'tax_rate': 125.0}
        )
        self.assertEqual(tax_resp.status_code, 400)

    def test_invoice_ownership_and_access_control(self):
        """Test 5: Customers can access only their own invoices; other customers receive HTTP 403."""
        # Generate invoice for Customer 1
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        # Customer 1 can view
        c1_resp = self.client.get(f'/api/v1/invoices/{inv_id}', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(c1_resp.status_code, 200)

        # Customer 2 is denied access (HTTP 403)
        c2_resp = self.client.get(f'/api/v1/invoices/{inv_id}', headers=self.auth_headers(self.cust2_token))
        self.assertEqual(c2_resp.status_code, 403)

        # Customer 2 is denied PDF download (HTTP 403)
        c2_pdf = self.client.get(f'/api/v1/invoices/{inv_id}/pdf', headers=self.auth_headers(self.cust2_token))
        self.assertEqual(c2_pdf.status_code, 403)

        # Unauthenticated request rejected (HTTP 401)
        anon_resp = self.client.get(f'/api/v1/invoices/{inv_id}')
        self.assertEqual(anon_resp.status_code, 401)

    def test_pdf_generation_endpoint(self):
        """Test 6: Valid invoice generates genuine binary PDF with no fabricated business details and clean glyphs."""
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        pdf_resp = self.client.get(f'/api/v1/invoices/{inv_id}/pdf', headers=self.auth_headers(self.cust1_token))
        self.assertEqual(pdf_resp.status_code, 200)
        self.assertEqual(pdf_resp.content_type, 'application/pdf')
        # PDF documents start with %PDF and end with %%EOF
        self.assertTrue(pdf_resp.data.startswith(b'%PDF'))
        self.assertTrue(b'%%EOF' in pdf_resp.data)
        # Confirm no missing glyph font substitutions (ZapfDingbats square boxes)
        self.assertNotIn(b'ZapfDingbats', pdf_resp.data)
        # Confirm fabricated dummy GSTIN 29AABCU9603R1ZM does not appear in the PDF binary stream
        self.assertNotIn(b'29AABCU9603R1ZM', pdf_resp.data)

    def test_pdf_currency_and_glyph_safety(self):
        """Test 6b: Currency formatting and text sanitization prevents blank missing-glyph boxes."""
        from app.utils.pdf_generator import format_currency_inr, sanitize_pdf_text

        # Test Indian numbering system comma grouping with safe ASCII Rs. prefix
        self.assertEqual(format_currency_inr(499), "Rs. 499.00")
        self.assertEqual(format_currency_inr(1499), "Rs. 1,499.00")
        self.assertEqual(format_currency_inr(12500), "Rs. 12,500.00")
        self.assertEqual(format_currency_inr(125000), "Rs. 1,25,000.00")
        self.assertEqual(format_currency_inr(1250000), "Rs. 12,50,000.00")
        self.assertEqual(format_currency_inr(-150.50), "-Rs. 150.50")
        self.assertEqual(format_currency_inr(0), "Rs. 0.00")

        # Test text sanitization: replaces Rupee symbol and smart quotes with safe equivalents
        self.assertEqual(sanitize_pdf_text("Total: \u20b95,000"), "Total: Rs. 5,000")
        self.assertEqual(sanitize_pdf_text("Special \u2018Discount\u2019"), "Special 'Discount'")
        self.assertEqual(sanitize_pdf_text(None), "")

    def test_webhook_cryptographic_verification_and_idempotency(self):
        """Test 12: Server-to-server webhook verification and duplicate delivery handling."""
        import hmac
        import hashlib
        self.app.config['RAZORPAY_WEBHOOK_SECRET'] = 'webhook_secret_key_5544'

        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        # Initiate order to generate gateway_order_id in DB
        order_resp = self.client.post(
            f'/api/v1/invoices/{inv_id}/payments/order',
            headers=self.auth_headers(self.cust1_token)
        )
        order_data = order_resp.get_json()['data']
        gateway_order_id = order_data['gateway_order_id']

        webhook_payload = json.dumps({
            'event': 'payment.captured',
            'payload': {
                'payment': {
                    'entity': {
                        'id': 'pay_hook_998877',
                        'order_id': gateway_order_id,
                        'amount': int(order_data['amount_paise']),
                        'status': 'captured'
                    }
                }
            }
        })

        # 1. Invalid signature is rejected
        bad_hook = self.client.post(
            '/api/v1/invoices/payments/webhook',
            data=webhook_payload,
            headers={
                'Content-Type': 'application/json',
                'X-Razorpay-Signature': 'invalid_hmac_signature'
            }
        )
        self.assertEqual(bad_hook.status_code, 400)

        # 2. Valid signature is processed successfully
        valid_hook_sig = hmac.new('webhook_secret_key_5544'.encode('utf-8'), webhook_payload.encode('utf-8'), hashlib.sha256).hexdigest()
        good_hook = self.client.post(
            '/api/v1/invoices/payments/webhook',
            data=webhook_payload,
            headers={
                'Content-Type': 'application/json',
                'X-Razorpay-Signature': valid_hook_sig
            }
        )
        self.assertEqual(good_hook.status_code, 200)

        inv = db.session.get(Invoice, inv_id)
        self.assertEqual(inv.payment_status, 'paid')

        # 3. Duplicate webhook delivery handled idempotently without error
        dup_hook = self.client.post(
            '/api/v1/invoices/payments/webhook',
            data=webhook_payload,
            headers={
                'Content-Type': 'application/json',
                'X-Razorpay-Signature': valid_hook_sig
            }
        )
        self.assertEqual(dup_hook.status_code, 200)

    def test_payment_order_creation_and_verification_lifecycle(self):
        """Test 7: Complete payment order initiation, cryptographic verification, and invoice settlement."""
        # 1. Generate invoice
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        # 2. Customer initiates payment order
        order_resp = self.client.post(
            f'/api/v1/invoices/{inv_id}/payments/order',
            headers=self.auth_headers(self.cust1_token)
        )
        self.assertEqual(order_resp.status_code, 200)
        order_data = order_resp.get_json()['data']
        self.assertTrue('gateway_order_id' in order_data)
        payment_ref = order_data['payment_reference']

        # Verify Payment record exists in DB in 'pending' status
        pay_record = Payment.query.filter_by(payment_reference=payment_ref).first()
        self.assertIsNotNone(pay_record)
        self.assertEqual(pay_record.payment_status, 'pending')

        # 3. Customer submits payment verification without configured gateway
        # Under audited rules, unconfigured development environment rejects simulated online verification
        verify_resp = self.client.post(
            '/api/v1/invoices/payments/verify',
            headers=self.auth_headers(self.cust1_token),
            json={
                'payment_reference': payment_ref,
                'gateway_order_id': order_data['gateway_order_id'],
                'gateway_payment_id': 'pay_test_succ_12345',
                'gateway_signature': 'test_valid_signature',
                'payment_method': 'upi'
            }
        )
        # Should be rejected because gateway keys are not configured
        self.assertEqual(verify_resp.status_code, 400)
        self.assertIn('not configured', verify_resp.get_json()['error'])

        # Now configure test gateway credentials and test genuine HMAC-SHA256 cryptographic verification
        import hmac
        import hashlib
        self.app.config['RAZORPAY_KEY_ID'] = 'rzp_live_test_key_12345'
        self.app.config['RAZORPAY_KEY_SECRET'] = 'secret_test_signature_key_9988'

        order_id = 'order_live_99887766'
        payment_id = 'pay_live_11223344'
        msg = f"{order_id}|{payment_id}".encode('utf-8')
        valid_signature = hmac.new('secret_test_signature_key_9988'.encode('utf-8'), msg, hashlib.sha256).hexdigest()

        # Update payment record with this order_id
        pay_record.gateway_order_id = order_id
        db.session.commit()

        # Test invalid signature fails
        invalid_resp = self.client.post(
            '/api/v1/invoices/payments/verify',
            headers=self.auth_headers(self.cust1_token),
            json={
                'payment_reference': payment_ref,
                'gateway_order_id': order_id,
                'gateway_payment_id': payment_id,
                'gateway_signature': 'forged_or_invalid_signature',
                'payment_method': 'gateway'
            }
        )
        self.assertEqual(invalid_resp.status_code, 400)
        self.assertIn('failed', invalid_resp.get_json()['error'].lower())

        # Test valid cryptographic signature succeeds
        valid_resp = self.client.post(
            '/api/v1/invoices/payments/verify',
            headers=self.auth_headers(self.cust1_token),
            json={
                'payment_reference': payment_ref,
                'gateway_order_id': order_id,
                'gateway_payment_id': payment_id,
                'gateway_signature': valid_signature,
                'payment_method': 'gateway'
            }
        )
        self.assertEqual(valid_resp.status_code, 200)

        # 4. Confirm DB records updated
        db.session.refresh(pay_record)
        self.assertEqual(pay_record.payment_status, 'successful')

        inv_record = db.session.get(Invoice, inv_id)
        self.assertEqual(inv_record.payment_status, 'paid')
        self.assertEqual(inv_record.payment_method, 'gateway')
        self.assertIsNotNone(inv_record.paid_at)

        # 5. Idempotent re-submission succeeds without duplicate payments
        verify_again = self.client.post(
            '/api/v1/invoices/payments/verify',
            headers=self.auth_headers(self.cust1_token),
            json={
                'payment_reference': payment_ref,
                'gateway_order_id': order_id,
                'gateway_payment_id': payment_id,
                'gateway_signature': valid_signature
            }
        )
        self.assertEqual(verify_again.status_code, 200)
        self.assertEqual(Payment.query.filter_by(invoice_id=inv_id).count(), 1)

    def test_invalid_payment_verification_rejected(self):
        """Test 8: Missing or malformed payment verification payloads are rejected."""
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        # Missing order_id
        bad_resp = self.client.post(
            '/api/v1/invoices/payments/verify',
            headers=self.auth_headers(self.cust1_token),
            json={'gateway_payment_id': 'pay_12345'}
        )
        self.assertEqual(bad_resp.status_code, 400)

    def test_authorized_offline_payment_recording(self):
        """Test 9: Staff or Admin records offline settlement (cash/card/UPI); customers are forbidden."""
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        # Customer attempting offline recording receives HTTP 403
        cust_attempt = self.client.post(
            f'/api/v1/invoices/{inv_id}/payments/record-offline',
            headers=self.auth_headers(self.cust1_token),
            json={'payment_method': 'cash', 'transaction_notes': 'Receipt #123'}
        )
        self.assertEqual(cust_attempt.status_code, 403)

        # Staff records verified offline cash payment
        staff_record = self.client.post(
            f'/api/v1/invoices/{inv_id}/payments/record-offline',
            headers=self.auth_headers(self.staff_token),
            json={
                'payment_method': 'cash',
                'transaction_notes': 'Counter cash receipt #REC-8849 confirmed by floor manager'
            }
        )
        self.assertEqual(staff_record.status_code, 200)

        inv = db.session.get(Invoice, inv_id)
        self.assertEqual(inv.payment_status, 'paid')
        self.assertEqual(inv.payment_method, 'cash')
        self.assertIsNotNone(inv.paid_at)

    def test_admin_invoice_and_payment_management(self):
        """Test 10: Admin queries workshop ledger and cancels an unpaid invoice with audit reason."""
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']

        # Admin lists all invoices
        admin_list = self.client.get('/api/v1/admin/invoices', headers=self.auth_headers(self.admin_token))
        self.assertEqual(admin_list.status_code, 200)
        self.assertEqual(len(admin_list.get_json()['data']), 1)

        # Admin cancels invoice with required reason
        cancel_resp = self.client.patch(
            f'/api/v1/admin/invoices/{inv_id}/status',
            headers=self.auth_headers(self.admin_token),
            json={'status': 'cancelled', 'reason': 'Customer requested billing revision for parts.'}
        )
        self.assertEqual(cancel_resp.status_code, 200)
        inv = db.session.get(Invoice, inv_id)
        self.assertEqual(inv.status, 'cancelled')
        self.assertIn('Customer requested billing revision', inv.notes)

    def test_invoice_snapshot_integrity_when_catalog_changes(self):
        """Test 11: Updating catalog prices does NOT alter historical line item rates or invoice totals."""
        gen = self.client.post(
            '/api/v1/invoices/generate',
            headers=self.auth_headers(self.staff_token),
            json={'job_card_id': self.job_card1.id}
        )
        inv_id = gen.get_json()['data']['id']
        inv_before = db.session.get(Invoice, inv_id)
        orig_total = inv_before.total_amount

        # Update service catalog base price
        self.service1.base_price = Decimal('9999.00')
        db.session.commit()

        # Re-fetch invoice and confirm price snapshot remains identical
        inv_after = db.session.get(Invoice, inv_id)
        self.assertEqual(inv_after.total_amount, orig_total)


if __name__ == '__main__':
    unittest.main()
