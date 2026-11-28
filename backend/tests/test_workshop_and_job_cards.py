import unittest
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from app import create_app
from app.extensions import db
from app.models import User, Vehicle, ServiceCategory, Service, Booking, JobCard, JobCardPart, JobCardLog


class WorkshopAndJobCardTestCase(unittest.TestCase):
    """Integration & Unit tests for Workshop Staff Module & Job Card Lifecycle (Phase 4)."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()

        db.create_all()

        # 1. Seed Service Catalog
        self.cat = ServiceCategory(name='General Service', description='Routine checks')
        db.session.add(self.cat)
        db.session.commit()

        self.service = Service(
            category_id=self.cat.id,
            name='Standard Inspection',
            description='100-point inspection',
            base_price=Decimal('50.00'),
            estimated_hours=Decimal('1.0'),
            is_active=True
        )
        db.session.add(self.service)
        db.session.commit()

        # 2. Seed Users across roles
        self.admin = self.create_user('admin@workshop.com', 'AdminPass123', 'Workshop Admin', '+1-555-0001', 'admin')
        self.staff1 = self.create_user('tech1@workshop.com', 'StaffPass123', 'Lead Mechanic John', '+1-555-0002', 'staff')
        self.staff2 = self.create_user('tech2@workshop.com', 'StaffPass123', 'Mechanic Dave', '+1-555-0003', 'staff')
        self.cust1 = self.create_user('customer1@test.com', 'CustPass123', 'Customer One', '+1-555-0101', 'customer')
        self.cust2 = self.create_user('customer2@test.com', 'CustPass123', 'Customer Two', '+1-555-0102', 'customer')

        # 3. Retrieve JWT tokens
        self.admin_token = self.get_token('admin@workshop.com', 'AdminPass123')
        self.staff_token = self.get_token('tech1@workshop.com', 'StaffPass123')
        self.cust1_token = self.get_token('customer1@test.com', 'CustPass123')
        self.cust2_token = self.get_token('customer2@test.com', 'CustPass123')

        # 4. Seed Vehicles
        self.v1 = Vehicle(user_id=self.cust1.id, license_plate='TEST-001', make='Honda', model='Civic', year=2021, current_mileage=25000)
        self.v2 = Vehicle(user_id=self.cust2.id, license_plate='TEST-002', make='Toyota', model='Corolla', year=2020, current_mileage=45000)
        db.session.add_all([self.v1, self.v2])
        db.session.commit()

        self.future_date = (date.today() + timedelta(days=3)).isoformat()
        self.slot = '09:00 - 11:00'

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.app_context.pop()

    def create_user(self, email, password, full_name, phone, role):
        user = User(email=email.lower(), full_name=full_name, phone=phone, role=role, is_active=True)
        user.set_password(password)
        db.session.add(user)
        db.session.commit()
        return user

    def get_token(self, email, password):
        resp = self.client.post('/api/v1/auth/login', json={'email': email, 'password': password})
        return resp.get_json()['data']['token']

    def create_booking_helper(self, user_token, vehicle_id, scheduled_date=None, slot=None):
        resp = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {user_token}'}, json={
            'vehicle_id': vehicle_id,
            'scheduled_date': scheduled_date or self.future_date,
            'scheduled_slot': slot or self.slot,
            'service_ids': [self.service.id],
            'customer_notes': 'Slight vibration at high speed.'
        })
        return resp.get_json()['data']

    # --- MODULE 1 & 4: DASHBOARD & AUTHORIZATION ---

    def test_customer_cannot_access_workshop_dashboard_or_mechanics(self):
        """Test 1: Customer role is denied access (HTTP 403) to workshop dashboard and mechanics list."""
        resp_dash = self.client.get('/api/v1/workshop/dashboard', headers={'Authorization': f'Bearer {self.cust1_token}'})
        self.assertEqual(resp_dash.status_code, 403)

        resp_mech = self.client.get('/api/v1/workshop/mechanics', headers={'Authorization': f'Bearer {self.cust1_token}'})
        self.assertEqual(resp_mech.status_code, 403)

    def test_staff_dashboard_statistics(self):
        """Test 2: Staff can view live operational stats, upcoming bookings, and activity."""
        # Create a pending booking
        self.create_booking_helper(self.cust1_token, self.v1.id)

        resp = self.client.get('/api/v1/workshop/dashboard', headers={'Authorization': f'Bearer {self.staff_token}'})
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data['success'])
        self.assertEqual(data['stats']['pending_bookings'], 1)
        self.assertEqual(data['stats']['confirmed_bookings'], 0)
        self.assertEqual(len(data['upcoming_appointments']), 1)

    def test_eligible_mechanics_listing(self):
        """Test 3: Staff can query active mechanics and their live active job counts."""
        resp = self.client.get('/api/v1/workshop/mechanics', headers={'Authorization': f'Bearer {self.staff_token}'})
        self.assertEqual(resp.status_code, 200)
        mechanics = resp.get_json()['data']
        self.assertEqual(len(mechanics), 2) # tech1 and tech2
        names = [m['full_name'] for m in mechanics]
        self.assertIn('Lead Mechanic John', names)
        self.assertIn('Mechanic Dave', names)

    # --- MODULE 2: BOOKING ACCEPTANCE & REJECTION ---

    def test_staff_accept_booking(self):
        """Test 4: Staff accepts pending booking -> status transitions to confirmed."""
        b = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.assertEqual(b['status'], 'pending')

        resp = self.client.patch(f'/api/v1/bookings/{b["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()['data']['status'], 'confirmed')

        # Customer attempting to accept gets 403
        b2 = self.create_booking_helper(self.cust2_token, self.v2.id, slot='11:00 - 13:00')
        resp_unauth = self.client.patch(f'/api/v1/bookings/{b2["id"]}/accept', headers={'Authorization': f'Bearer {self.cust1_token}'})
        self.assertEqual(resp_unauth.status_code, 403)

    def test_staff_reject_booking_requires_reason(self):
        """Test 5: Rejection requires non-empty rejection_reason; missing reason returns HTTP 400."""
        b = self.create_booking_helper(self.cust1_token, self.v1.id)

        # Missing reason
        resp_empty = self.client.patch(f'/api/v1/bookings/{b["id"]}/reject', headers={'Authorization': f'Bearer {self.staff_token}'}, json={})
        self.assertEqual(resp_empty.status_code, 400)
        self.assertIn('mandatory', resp_empty.get_json()['error'])

        # Valid rejection with reason
        resp_ok = self.client.patch(f'/api/v1/bookings/{b["id"]}/reject', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'rejection_reason': 'Workshop fully reserved for scheduled machinery maintenance.'
        })
        self.assertEqual(resp_ok.status_code, 200)
        self.assertEqual(resp_ok.get_json()['data']['status'], 'rejected')
        self.assertEqual(resp_ok.get_json()['data']['rejection_reason'], 'Workshop fully reserved for scheduled machinery maintenance.')

    def test_slot_released_upon_booking_rejection(self):
        """Test 6: Rejected booking releases reserved slot capacity and active vehicle uniqueness key."""
        b1 = self.create_booking_helper(self.cust1_token, self.v1.id)

        # Reject booking 1
        self.client.patch(f'/api/v1/bookings/{b1["id"]}/reject', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'rejection_reason': 'Capacity rebalancing'
        })

        # Booking DB model should have active_vehicle_id=None, slot_sequence=None
        b1_db = db.session.get(Booking, b1['id'])
        self.assertIsNone(b1_db.active_vehicle_id)
        self.assertIsNone(b1_db.slot_sequence)

        # Cust 1 can re-book the same vehicle on the same slot
        b1_rebook = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.assertEqual(b1_rebook['status'], 'pending')

    # --- MODULE 3 & 4: JOB CARD CREATION & MECHANIC ASSIGNMENT ---

    def test_job_card_creation_and_duplicate_prevention(self):
        """Test 7: Job card is created from confirmed booking; duplicate creation is rejected (HTTP 409)."""
        b = self.create_booking_helper(self.cust1_token, self.v1.id)
        # Accept booking first
        self.client.patch(f'/api/v1/bookings/{b["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})

        payload = {
            'booking_id': b['id'],
            'odometer_reading_in': 25420,
            'customer_complaints': 'Front brake noise',
            'diagnostic_notes': 'Initial visual brake pad thickness check required',
            'mechanic_id': self.staff1.id
        }

        # Create job card
        resp = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json=payload)
        self.assertEqual(resp.status_code, 201)
        jc_data = resp.get_json()['data']
        self.assertTrue(jc_data['job_card_number'].startswith('JC-'))
        self.assertEqual(jc_data['status'], 'inspection')
        self.assertEqual(jc_data['odometer_reading_in'], 25420)
        self.assertEqual(jc_data['mechanic_id'], self.staff1.id)
        self.assertEqual(jc_data['mechanic_name'], 'Lead Mechanic John')

        # Verify initial audit log created
        self.assertEqual(len(jc_data['logs']), 1)
        self.assertEqual(jc_data['logs'][0]['new_status'], 'inspection')

        # Verify booking transitioned to in_progress
        b_updated = db.session.get(Booking, b['id'])
        self.assertEqual(b_updated.status, 'in_progress')

        # Attempt duplicate creation for same booking -> HTTP 409
        dup_resp = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json=payload)
        self.assertEqual(dup_resp.status_code, 409)

    def test_mechanic_assignment_and_reassignment(self):
        """Test 8: Staff can assign and reassign a mechanic with audit trail logging."""
        b = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.client.patch(f'/api/v1/bookings/{b["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})

        jc_resp = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'booking_id': b['id'],
            'mechanic_id': self.staff1.id
        })
        jc_id = jc_resp.get_json()['data']['id']

        # Reassign to tech2
        reassign_resp = self.client.patch(f'/api/v1/job-cards/{jc_id}/assign-mechanic', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'mechanic_id': self.staff2.id
        })
        self.assertEqual(reassign_resp.status_code, 200)
        updated_jc = reassign_resp.get_json()['data']
        self.assertEqual(updated_jc['mechanic_id'], self.staff2.id)
        self.assertEqual(updated_jc['mechanic_name'], 'Mechanic Dave')

        # Verify log entry created for reassignment
        logs = updated_jc['logs']
        reassign_log = [l for l in logs if 'Mechanic Dave' in l['notes']]
        self.assertTrue(len(reassign_log) > 0)

    # --- MODULE 5: REPAIR PROGRESS & STATE MACHINE ---

    def test_valid_and_invalid_stage_transitions(self):
        """Test 9: Job card follows valid state machine; invalid transitions are rejected (HTTP 400)."""
        b = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.client.patch(f'/api/v1/bookings/{b["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})

        jc = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'booking_id': b['id']
        }).get_json()['data']
        jc_id = jc['id']

        # Invalid transition: inspection -> completed directly (not permitted)
        bad_resp = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'status': 'completed'
        })
        self.assertEqual(bad_resp.status_code, 400)
        self.assertIn('Invalid status transition', bad_resp.get_json()['error'])

        # Valid: inspection -> parts_pending
        step1 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'status': 'parts_pending', 'notes': 'Awaiting front brake pads delivery'
        })
        self.assertEqual(step1.status_code, 200)
        self.assertEqual(step1.get_json()['data']['status'], 'parts_pending')

        # Valid: parts_pending -> in_progress
        step2 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'status': 'in_progress', 'notes': 'Parts arrived. Disassembly underway.'
        })
        self.assertEqual(step2.status_code, 200)

        # Valid: in_progress -> quality_check
        step3 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'status': 'quality_check', 'notes': 'Service complete. Road test & QC.'
        })
        self.assertEqual(step3.status_code, 200)

        # Valid: quality_check -> completed
        step4 = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'status': 'completed', 'notes': 'All QC checks passed. Ready for vehicle delivery.'
        })
        self.assertEqual(step4.status_code, 200)
        completed_jc = step4.get_json()['data']
        self.assertEqual(completed_jc['status'], 'completed')
        self.assertIsNotNone(completed_jc['completed_at'])

        # Verify associated booking is also marked completed
        b_done = db.session.get(Booking, b['id'])
        self.assertEqual(b_done.status, 'completed')

        # Attempt to transition once in completed (terminal state) -> HTTP 400
        post_complete = self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'status': 'in_progress'
        })
        self.assertEqual(post_complete.status_code, 400)

    # --- MODULE 6: PARTS & LABOUR RECORDS ---

    def test_parts_and_labour_management(self):
        """Test 10: Staff records parts and labour with decimal precision and total calculations."""
        b = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.client.patch(f'/api/v1/bookings/{b["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})

        jc = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'booking_id': b['id']
        }).get_json()['data']
        jc_id = jc['id']

        # Add Part 1: Front Brake Pad Set (qty 2 @ 45.50)
        p1_res = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'part_name': 'Front Brake Pad Set',
            'part_number': 'BP-F-8821',
            'quantity': 2,
            'unit_price': 45.50
        })
        self.assertEqual(p1_res.status_code, 201)
        jc_updated = p1_res.get_json()['data']
        self.assertEqual(len(jc_updated['parts']), 1)
        self.assertEqual(jc_updated['parts'][0]['total_price'], 91.00)

        # Add Part 2: Dot 4 Brake Fluid (qty 1 @ 15.00)
        p2_res = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'part_name': 'Brake Fluid Dot 4',
            'quantity': 1,
            'unit_price': 15.00
        })
        self.assertEqual(p2_res.status_code, 201)
        self.assertEqual(p2_res.get_json()['data']['parts_total'], 106.00)

        # Update Labour charge
        labour_res = self.client.patch(f'/api/v1/job-cards/{jc_id}/labour', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'labour_charge': 85.00,
            'labour_description': '2.0 hours caliper dismantling and brake line bleeding.'
        })
        self.assertEqual(labour_res.status_code, 200)
        self.assertEqual(labour_res.get_json()['data']['labour_charge'], 85.00)
        self.assertEqual(labour_res.get_json()['data']['labour_description'], '2.0 hours caliper dismantling and brake line bleeding.')

        # Delete Part 2
        p2_id = p2_res.get_json()['data']['parts'][1]['id']
        del_res = self.client.delete(f'/api/v1/job-cards/{jc_id}/parts/{p2_id}', headers={'Authorization': f'Bearer {self.staff_token}'})
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(del_res.get_json()['data']['parts_total'], 91.00)

    def test_job_card_parts_validation_and_lifecycle(self):
        """Test 10b: Staff parts addition enforces validation rules and stage restrictions."""
        b1 = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.client.patch(f'/api/v1/bookings/{b1["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})

        jc = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'booking_id': b1['id']
        }).get_json()['data']
        jc_id = jc['id']

        # Missing part_name -> HTTP 400
        res_no_name = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'quantity': 1,
            'unit_price': 50.0
        })
        self.assertEqual(res_no_name.status_code, 400)
        self.assertIn('part_name is required', res_no_name.get_json()['error'])

        # Invalid quantity (<= 0) -> HTTP 400
        res_zero_qty = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'part_name': 'Oil Filter',
            'quantity': 0,
            'unit_price': 25.0
        })
        self.assertEqual(res_zero_qty.status_code, 400)

        # Invalid unit price (< 0) -> HTTP 400
        res_neg_price = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'part_name': 'Oil Filter',
            'quantity': 1,
            'unit_price': -10.0
        })
        self.assertEqual(res_neg_price.status_code, 400)

        # Add valid part with all fields
        res_valid = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'part_name': 'Synthetic Engine Oil 5W-40',
            'part_number': 'ENG-OIL-5W40',
            'quantity': 4,
            'unit_price': 750.00
        })
        self.assertEqual(res_valid.status_code, 201)
        part_data = res_valid.get_json()['data']['parts'][0]
        self.assertEqual(part_data['part_name'], 'Synthetic Engine Oil 5W-40')
        self.assertEqual(part_data['part_number'], 'ENG-OIL-5W40')
        self.assertEqual(part_data['quantity'], 4)
        self.assertEqual(part_data['unit_price'], 750.00)
        self.assertEqual(part_data['total_price'], 3000.00)
        self.assertEqual(res_valid.get_json()['data']['parts_total'], 3000.00)

        # Non-existent part removal -> HTTP 404
        res_del_404 = self.client.delete(f'/api/v1/job-cards/{jc_id}/parts/99999', headers={'Authorization': f'Bearer {self.staff_token}'})
        self.assertEqual(res_del_404.status_code, 404)

        # Transition job card to completed through valid state machine:
        # inspection -> in_progress -> quality_check -> completed
        self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={'status': 'in_progress'})
        self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={'status': 'quality_check'})
        self.client.patch(f'/api/v1/job-cards/{jc_id}/status', headers={'Authorization': f'Bearer {self.staff_token}'}, json={'status': 'completed'})

        # Adding part to completed job card -> HTTP 400
        res_post_completed = self.client.post(f'/api/v1/job-cards/{jc_id}/parts', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'part_name': 'Air Filter',
            'quantity': 1,
            'unit_price': 400.0
        })
        self.assertEqual(res_post_completed.status_code, 400)
        self.assertIn('Cannot add parts to a completed job card', res_post_completed.get_json()['error'])

        # Deleting part from completed job card -> HTTP 400
        res_del_completed = self.client.delete(f'/api/v1/job-cards/{jc_id}/parts/{part_data["id"]}', headers={'Authorization': f'Bearer {self.staff_token}'})
        self.assertEqual(res_del_completed.status_code, 400)
        self.assertIn('Cannot modify parts on a completed job card', res_del_completed.get_json()['error'])

    # --- MODULE 7: CUSTOMER ACCESS & PRIVILEGES ---

    def test_customer_access_permissions_to_job_cards(self):
        """Test 11: Customers can view only their own vehicle's job card, and cannot edit them."""
        b1 = self.create_booking_helper(self.cust1_token, self.v1.id)
        self.client.patch(f'/api/v1/bookings/{b1["id"]}/accept', headers={'Authorization': f'Bearer {self.staff_token}'})

        jc1 = self.client.post('/api/v1/job-cards', headers={'Authorization': f'Bearer {self.staff_token}'}, json={
            'booking_id': b1['id']
        }).get_json()['data']

        # Cust 1 can view their own job card
        get_cust1 = self.client.get(f'/api/v1/job-cards/{jc1["id"]}', headers={'Authorization': f'Bearer {self.cust1_token}'})
        self.assertEqual(get_cust1.status_code, 200)
        self.assertEqual(get_cust1.get_json()['data']['job_card_number'], jc1['job_card_number'])

        # Cust 2 cannot view Cust 1's job card -> HTTP 403
        get_cust2 = self.client.get(f'/api/v1/job-cards/{jc1["id"]}', headers={'Authorization': f'Bearer {self.cust2_token}'})
        self.assertEqual(get_cust2.status_code, 403)

        # Customers cannot modify job card status -> HTTP 403
        mut_status = self.client.patch(f'/api/v1/job-cards/{jc1["id"]}/status', headers={'Authorization': f'Bearer {self.cust1_token}'}, json={
            'status': 'in_progress'
        })
        self.assertEqual(mut_status.status_code, 403)

        # Customers cannot add parts -> HTTP 403
        mut_parts = self.client.post(f'/api/v1/job-cards/{jc1["id"]}/parts', headers={'Authorization': f'Bearer {self.cust1_token}'}, json={
            'part_name': 'Oil', 'quantity': 1, 'unit_price': 10
        })
        self.assertEqual(mut_parts.status_code, 403)


if __name__ == '__main__':
    unittest.main()
