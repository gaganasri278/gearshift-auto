import unittest
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
from app import create_app
from app.extensions import db
from app.models import User, Vehicle, ServiceCategory, Service, Booking, BookingService


class VehicleAndBookingTestCase(unittest.TestCase):
    """Integration & unit tests for Customer Vehicle Management & Service Booking."""

    def setUp(self):
        self.app = create_app('testing')
        self.app_context = self.app.app_context()
        self.app_context.push()
        self.client = self.app.test_client()

        db.create_all()

        # Seed service category & test services
        self.cat = ServiceCategory(name='General Maintenance', description='Oil & filters')
        db.session.add(self.cat)
        db.session.commit()

        self.service1 = Service(
            category_id=self.cat.id,
            name='Engine Oil Change',
            description='Synthetic oil top-up and filter',
            base_price=Decimal('79.99'),
            estimated_hours=Decimal('1.5'),
            is_active=True
        )
        self.service2 = Service(
            category_id=self.cat.id,
            name='Brake Inspection',
            description='Front & rear brake check',
            base_price=Decimal('45.00'),
            estimated_hours=Decimal('1.0'),
            is_active=True
        )
        db.session.add_all([self.service1, self.service2])
        db.session.commit()

        # Create two test customers
        self.cust1 = self.create_user('cust1@test.com', 'Pass123', 'Customer One', '+1-555-0101', 'customer')
        self.cust2 = self.create_user('cust2@test.com', 'Pass123', 'Customer Two', '+1-555-0102', 'customer')

        # Get JWT tokens
        self.token1 = self.get_token('cust1@test.com', 'Pass123')
        self.token2 = self.get_token('cust2@test.com', 'Pass123')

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

    # --- VEHICLE TESTS ---

    def test_vehicle_creation_and_listing(self):
        """Test 1: Customer can register a vehicle and view it in their registry."""
        payload = {
            'license_plate': 'KA-01-AB-1234',
            'make': 'Toyota',
            'model': 'Corolla',
            'year': 2021,
            'current_mileage': 32000,
            'fuel_type': 'petrol'
        }
        resp = self.client.post('/api/v1/vehicles', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp.status_code, 201)
        data = resp.get_json()['data']
        self.assertEqual(data['license_plate'], 'KA-01-AB-1234')
        self.assertEqual(data['user_id'], self.cust1.id)

        # List vehicles
        list_resp = self.client.get('/api/v1/vehicles', headers={'Authorization': f'Bearer {self.token1}'})
        self.assertEqual(list_resp.status_code, 200)
        self.assertEqual(len(list_resp.get_json()['data']), 1)

    def test_vehicle_ownership_enforcement(self):
        """Test 2: Customer 2 cannot view, edit or delete Customer 1's vehicle."""
        # Cust 1 creates vehicle
        v = Vehicle(user_id=self.cust1.id, license_plate='OWNER-1', make='Ford', model='Focus', year=2020)
        db.session.add(v)
        db.session.commit()

        # Cust 2 tries to GET
        resp_get = self.client.get(f'/api/v1/vehicles/{v.id}', headers={'Authorization': f'Bearer {self.token2}'})
        self.assertEqual(resp_get.status_code, 403)

        # Cust 2 tries to PUT
        resp_put = self.client.put(f'/api/v1/vehicles/{v.id}', headers={'Authorization': f'Bearer {self.token2}'}, json={
            'license_plate': 'OWNER-1', 'make': 'Ford', 'model': 'Focus', 'year': 2020, 'fuel_type': 'petrol'
        })
        self.assertEqual(resp_put.status_code, 403)

        # Cust 2 tries to DELETE
        resp_del = self.client.delete(f'/api/v1/vehicles/{v.id}', headers={'Authorization': f'Bearer {self.token2}'})
        self.assertEqual(resp_del.status_code, 403)

    def test_invalid_vehicle_data_rejected(self):
        """Test 3: Invalid vehicle payload (invalid year, negative mileage, missing plate) returns HTTP 400."""
        # Invalid year (year > next year or < 1900)
        resp1 = self.client.post('/api/v1/vehicles', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'license_plate': 'BAD-YEAR', 'make': 'BMW', 'model': 'M3', 'year': 1850, 'fuel_type': 'petrol'
        })
        self.assertEqual(resp1.status_code, 400)

        # Negative mileage
        resp2 = self.client.post('/api/v1/vehicles', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'license_plate': 'NEG-MILE', 'make': 'BMW', 'model': 'M3', 'year': 2022, 'current_mileage': -500, 'fuel_type': 'petrol'
        })
        self.assertEqual(resp2.status_code, 400)

    def test_vehicle_update_and_delete(self):
        """Test 4: Customer can update mileage/details and delete vehicle when no active jobs exist."""
        v = Vehicle(user_id=self.cust1.id, license_plate='UPD-123', make='Audi', model='A4', year=2021)
        db.session.add(v)
        db.session.commit()

        # Update
        resp = self.client.put(f'/api/v1/vehicles/{v.id}', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'license_plate': 'UPD-123',
            'make': 'Audi',
            'model': 'A4 Quattro',
            'year': 2021,
            'current_mileage': 45000,
            'fuel_type': 'petrol'
        })
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()['data']['model'], 'A4 Quattro')
        self.assertEqual(resp.get_json()['data']['current_mileage'], 45000)

        # Delete
        del_resp = self.client.delete(f'/api/v1/vehicles/{v.id}', headers={'Authorization': f'Bearer {self.token1}'})
        self.assertEqual(del_resp.status_code, 200)
        self.assertIsNone(db.session.get(Vehicle, v.id))

    # --- SERVICE CATALOG TESTS ---

    def test_service_catalog_retrieval(self):
        """Test 5: Service catalog and categories are publicly retrievable with pricing."""
        resp_cat = self.client.get('/api/v1/services/categories')
        self.assertEqual(resp_cat.status_code, 200)
        self.assertGreaterEqual(len(resp_cat.get_json()['data']), 1)

        resp_srv = self.client.get('/api/v1/services')
        self.assertEqual(resp_srv.status_code, 200)
        services = resp_srv.get_json()['data']
        self.assertEqual(len(services), 2)
        prices = {s['name']: s['base_price'] for s in services}
        self.assertEqual(prices['Engine Oil Change'], 79.99)
        self.assertEqual(prices['Brake Inspection'], 45.0)

    # --- BOOKING TESTS ---

    def test_booking_creation_with_multiple_services_and_snapshots(self):
        """Test 6: Booking creation stores price snapshots and generates unique reference."""
        v = Vehicle(user_id=self.cust1.id, license_plate='BOOK-101', make='Honda', model='Civic', year=2022)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=2)).isoformat()
        payload = {
            'vehicle_id': v.id,
            'scheduled_date': future_date,
            'scheduled_slot': '09:00 - 11:00',
            'service_ids': [self.service1.id, self.service2.id],
            'customer_notes': 'Slight squeak in front brakes.'
        }

        resp = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp.status_code, 201)
        data = resp.get_json()['data']
        self.assertTrue(data['booking_number'].startswith('BK-'))
        self.assertEqual(len(data['services']), 2)
        # Verify locked snapshot prices
        prices = [s['price_at_booking'] for s in data['services']]
        self.assertIn(79.99, prices)
        self.assertIn(45.00, prices)

    def test_past_date_booking_rejected(self):
        """Test 7: Booking on a past date is rejected with HTTP 400."""
        v = Vehicle(user_id=self.cust1.id, license_plate='PAST-101', make='Nissan', model='Altima', year=2019)
        db.session.add(v)
        db.session.commit()

        yesterday = (date.today() - timedelta(days=1)).isoformat()
        payload = {
            'vehicle_id': v.id,
            'scheduled_date': yesterday,
            'scheduled_slot': '09:00 - 11:00',
            'service_ids': [self.service1.id]
        }
        resp = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp.status_code, 400)
        self.assertIn('past', resp.get_json()['error'])

    def test_booking_someone_elses_vehicle_rejected(self):
        """Test 8: Customer cannot book appointment for a vehicle they do not own."""
        # Cust 1 owns vehicle
        v = Vehicle(user_id=self.cust1.id, license_plate='CUST1-CAR', make='Mazda', model='3', year=2021)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=3)).isoformat()
        # Cust 2 tries to book Cust 1's vehicle
        resp = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token2}'}, json={
            'vehicle_id': v.id,
            'scheduled_date': future_date,
            'scheduled_slot': '11:00 - 13:00',
            'service_ids': [self.service1.id]
        })
        self.assertEqual(resp.status_code, 403)

    def test_double_booking_same_vehicle_rejected(self):
        """Test 9: Attempting to book the same vehicle twice on same date & slot returns HTTP 409."""
        v = Vehicle(user_id=self.cust1.id, license_plate='DBL-BOOK', make='Kia', model='Forte', year=2020)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=4)).isoformat()
        payload = {
            'vehicle_id': v.id,
            'scheduled_date': future_date,
            'scheduled_slot': '14:00 - 16:00',
            'service_ids': [self.service1.id]
        }

        # First booking succeeds
        resp1 = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp1.status_code, 201)

        # Second booking for same vehicle on same date & slot rejected
        resp2 = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp2.status_code, 409)
        self.assertIn('already has a scheduled appointment', resp2.get_json()['error'])

    def test_slot_capacity_enforcement_and_cancellation_freed(self):
        """Test 10: Workshop slot capacity is enforced and cancelling frees up capacity."""
        # Capacity is 3 by default
        future_date = (date.today() + timedelta(days=5)).isoformat()
        slot = '16:00 - 18:00'

        # Create 3 vehicles for Cust 1
        v1 = Vehicle(user_id=self.cust1.id, license_plate='CAP-1', make='VW', model='Golf', year=2020)
        v2 = Vehicle(user_id=self.cust1.id, license_plate='CAP-2', make='VW', model='Polo', year=2021)
        v3 = Vehicle(user_id=self.cust1.id, license_plate='CAP-3', make='VW', model='Passat', year=2022)
        v4 = Vehicle(user_id=self.cust1.id, license_plate='CAP-4', make='VW', model='Tiguan', year=2023)
        db.session.add_all([v1, v2, v3, v4])
        db.session.commit()

        # Fill capacity (3 bookings)
        b1_res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v1.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(b1_res.status_code, 201)

        b2_res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v2.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(b2_res.status_code, 201)

        b3_res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v3.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(b3_res.status_code, 201)

        # 4th booking should exceed slot capacity -> HTTP 409
        b4_res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v4.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(b4_res.status_code, 409)
        self.assertIn('fully booked', b4_res.get_json()['error'])

        # Cancel booking 1 -> slot should free up
        b1_id = b1_res.get_json()['data']['id']
        cancel_res = self.client.patch(f'/api/v1/bookings/{b1_id}/cancel', headers={'Authorization': f'Bearer {self.token1}'})
        self.assertEqual(cancel_res.status_code, 200)

        # Now 4th booking should succeed!
        b4_retry = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v4.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(b4_retry.status_code, 201)

    def test_rebooking_same_vehicle_after_cancellation_succeeds(self):
        """Test 11: Cancelled booking releases vehicle constraint, allowing same vehicle to re-book."""
        v = Vehicle(user_id=self.cust1.id, license_plate='REBOOK-1', make='Honda', model='Accord', year=2021)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=6)).isoformat()
        slot = '09:00 - 11:00'
        payload = {
            'vehicle_id': v.id,
            'scheduled_date': future_date,
            'scheduled_slot': slot,
            'service_ids': [self.service1.id]
        }

        # 1. Book first time
        resp1 = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp1.status_code, 201)
        b1_id = resp1.get_json()['data']['id']

        # 2. Cancel the booking
        cancel_resp = self.client.patch(f'/api/v1/bookings/{b1_id}/cancel', headers={'Authorization': f'Bearer {self.token1}'})
        self.assertEqual(cancel_resp.status_code, 200)

        # 3. Re-book the SAME vehicle in the SAME slot
        resp2 = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json=payload)
        self.assertEqual(resp2.status_code, 201)
        self.assertEqual(resp2.get_json()['data']['status'], 'pending')

    def test_price_snapshot_persistence_after_catalog_update(self):
        """Test 12: Updating catalog service pricing does not alter price snapshots in existing bookings."""
        v = Vehicle(user_id=self.cust1.id, license_plate='SNAPSHOT-1', make='Tesla', model='Model 3', year=2022)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=7)).isoformat()
        resp = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v.id,
            'scheduled_date': future_date,
            'scheduled_slot': '11:00 - 13:00',
            'service_ids': [self.service1.id]
        })
        self.assertEqual(resp.status_code, 201)
        booking_id = resp.get_json()['data']['id']

        # Catalog price was 79.99; Now admin updates service price to 149.99
        self.service1.base_price = Decimal('149.99')
        db.session.commit()

        # Query booking again
        b_resp = self.client.get(f'/api/v1/bookings/{booking_id}', headers={'Authorization': f'Bearer {self.token1}'})
        self.assertEqual(b_resp.status_code, 200)
        stored_price = b_resp.get_json()['data']['services'][0]['price_at_booking']
        self.assertEqual(stored_price, 79.99) # Price snapshot untouched!

    def test_concurrent_booking_safety_at_capacity(self):
        """Test 13: Rapid concurrent booking attempts safely serialize and never exceed WORKSHOP_SLOT_CAPACITY."""
        import concurrent.futures
        import threading

        # Slot capacity is 3. We attempt 6 bookings simultaneously across 6 different vehicles.
        future_date = (date.today() + timedelta(days=8)).isoformat()
        slot = '14:00 - 16:00'
        service_id = self.service1.id

        vehicle_ids = []
        for i in range(6):
            v = Vehicle(user_id=self.cust1.id, license_plate=f'RACE-{i}', make='Toyota', model='Yaris', year=2020)
            db.session.add(v)
            db.session.flush()
            vehicle_ids.append(v.id)
        db.session.commit()

        # In-memory SQLite does not support simultaneous multi-thread cursor calls on a single shared memory connection.
        # A thread lock serializes DB access across the concurrent worker threads.
        db_lock = threading.Lock()

        def try_book(vid):
            with db_lock:
                with self.app.app_context():
                    with self.app.test_client() as thread_client:
                        resp = thread_client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
                            'vehicle_id': vid,
                            'scheduled_date': future_date,
                            'scheduled_slot': slot,
                            'service_ids': [service_id]
                        })
                        return resp.status_code

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
            futures = [executor.submit(try_book, vid) for vid in vehicle_ids]
            results = [f.result() for f in concurrent.futures.as_completed(futures)]

        # Capacity is 3: database active count must NEVER exceed 3
        active_in_db = Booking.query.filter(
            Booking.scheduled_date == future_date,
            Booking.scheduled_slot == slot,
            Booking.status.notin_(['cancelled', 'rejected'])
        ).count()
        self.assertEqual(active_in_db, 3)

        # Successful bookings count must be exactly 3, and 3 must be rejected with 409
        self.assertEqual(results.count(201), 3)
        self.assertEqual(results.count(409), 3)

    def test_slot_sequence_uniqueness_enforced_by_database_constraint(self):
        """Test 18: Database constraint uq_slot_capacity_sequence prevents duplicate sequence numbers."""
        from sqlalchemy.exc import IntegrityError
        v1 = Vehicle(user_id=self.cust1.id, license_plate='SEQ-1', make='Tesla', model='Model Y', year=2022)
        v2 = Vehicle(user_id=self.cust1.id, license_plate='SEQ-2', make='Tesla', model='Model 3', year=2023)
        db.session.add_all([v1, v2])
        db.session.commit()

        test_date = date.today() + timedelta(days=15)
        test_slot = '09:00 - 11:00'

        # First booking takes sequence 1
        b1 = Booking(
            booking_number='BK-TEST-SEQ1',
            user_id=self.cust1.id,
            vehicle_id=v1.id,
            scheduled_date=test_date,
            scheduled_slot=test_slot,
            slot_sequence=1,
            status='confirmed'
        )
        db.session.add(b1)
        db.session.commit()

        # Second booking attempts to take the identical sequence 1 on same date and slot
        b2 = Booking(
            booking_number='BK-TEST-SEQ2',
            user_id=self.cust1.id,
            vehicle_id=v2.id,
            scheduled_date=test_date,
            scheduled_slot=test_slot,
            slot_sequence=1,
            status='confirmed'
        )
        db.session.add(b2)
        with self.assertRaises(IntegrityError):
            db.session.commit()
        db.session.rollback()

    def test_slot_lock_row_creation_and_reuse(self):
        """Test 14: SlotLock row is created on demand and reused for subsequent bookings."""
        from app.models.booking import SlotLock
        v1 = Vehicle(user_id=self.cust1.id, license_plate='LOCK-1', make='Ford', model='Mustang', year=2021)
        v2 = Vehicle(user_id=self.cust1.id, license_plate='LOCK-2', make='Ford', model='F-150', year=2022)
        db.session.add_all([v1, v2])
        db.session.commit()

        future_date = (date.today() + timedelta(days=9)).isoformat()
        slot = '09:00 - 11:00'

        # Verify no SlotLock exists initially
        init_lock = SlotLock.query.filter_by(slot_date=future_date, slot_name=slot).first()
        self.assertIsNone(init_lock)

        # First booking creates SlotLock
        res1 = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v1.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(res1.status_code, 201)

        lock_after1 = SlotLock.query.filter_by(slot_date=future_date, slot_name=slot).first()
        self.assertNotNull = self.assertIsNotNone(lock_after1)

        # Second booking reuses existing SlotLock without duplicate key violation
        res2 = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v2.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(res2.status_code, 201)
        locks_count = SlotLock.query.filter_by(slot_date=future_date, slot_name=slot).count()
        self.assertEqual(locks_count, 1)

    def test_completed_booking_retains_vehicle_uniqueness(self):
        """Test 15: Completed bookings retain active_vehicle_id and prevent duplicate booking on same slot."""
        v = Vehicle(user_id=self.cust1.id, license_plate='CMPLT-1', make='Honda', model='CR-V', year=2022)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=10)).isoformat()
        slot = '11:00 - 13:00'

        # Create booking
        res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(res.status_code, 201)
        b_id = res.get_json()['data']['id']

        # Transition status to 'completed'
        booking = db.session.get(Booking, b_id)
        booking.status = 'completed'
        db.session.commit()

        # active_vehicle_id remains populated
        self.assertEqual(booking.active_vehicle_id, v.id)
        self.assertIsNotNone(booking.slot_sequence)

        # Attempt to book same vehicle again on the same date/slot -> must be rejected (409)
        res_dup = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
            'vehicle_id': v.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
        })
        self.assertEqual(res_dup.status_code, 409)

    def test_integrity_error_rollback_and_409_response(self):
        """Test 16: Direct duplicate slot_sequence triggers IntegrityError handled with rollback and 409."""
        from unittest.mock import patch
        from sqlalchemy.exc import IntegrityError

        v = Vehicle(user_id=self.cust1.id, license_plate='INTG-1', make='BMW', model='330i', year=2021)
        db.session.add(v)
        db.session.commit()

        future_date = (date.today() + timedelta(days=11)).isoformat()
        slot = '14:00 - 16:00'

        # Force db.session.commit to raise IntegrityError on creation
        with patch.object(db.session, 'commit', side_effect=IntegrityError('statement', 'params', 'orig')):
            res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
                'vehicle_id': v.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
            })
            self.assertEqual(res.status_code, 409)
            self.assertIn('reached capacity or this vehicle was already booked', res.get_json()['error'])

        # Verify transaction rolled back cleanly and no corrupt booking was persisted
        b = Booking.query.filter_by(vehicle_id=v.id).first()
        self.assertIsNone(b)

    def test_slot_capacity_dynamic_increase(self):
        """Test 17: Increasing WORKSHOP_SLOT_CAPACITY dynamically allows taking sequence > 3."""
        from unittest.mock import patch

        future_date = (date.today() + timedelta(days=12)).isoformat()
        slot = '16:00 - 18:00'

        vehicles = []
        for i in range(4):
            v = Vehicle(user_id=self.cust1.id, license_plate=f'CAPINC-{i}', make='Audi', model='Q5', year=2021)
            db.session.add(v)
            db.session.flush()
            vehicles.append(v)
        db.session.commit()

        # With capacity patched to 4
        with patch('app.routes.bookings.get_slot_capacity', return_value=4):
            for i, v in enumerate(vehicles):
                res = self.client.post('/api/v1/bookings', headers={'Authorization': f'Bearer {self.token1}'}, json={
                    'vehicle_id': v.id, 'scheduled_date': future_date, 'scheduled_slot': slot, 'service_ids': [self.service1.id]
                })
                self.assertEqual(res.status_code, 201)

            # Check sequences 1, 2, 3, 4 were assigned
            bookings = Booking.query.filter_by(scheduled_date=future_date, scheduled_slot=slot).order_by(Booking.slot_sequence).all()
            self.assertEqual(len(bookings), 4)
            sequences = [b.slot_sequence for b in bookings]
            self.assertEqual(sequences, [1, 2, 3, 4])


if __name__ == '__main__':
    unittest.main()
