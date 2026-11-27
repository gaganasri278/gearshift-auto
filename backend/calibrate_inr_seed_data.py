"""
Deliberate Data Migration & Calibration Script: Transition from USD Seed to Sensible INR Pricing.
This script audits and updates catalog service pricing and existing dev seed records to standard Indian Rupee values.
"""
from decimal import Decimal
from app import create_app, db
from app.models import Service, Booking, BookingService, JobCard, JobCardPart

def calibrate_to_inr():
    app = create_app()
    with app.app_context():
        print("Starting INR currency data calibration...\n")

        # 1. Update Service Catalog Base Prices
        service_inr_map = {
            'Basic General Service': Decimal('1499.00'),
            'Comprehensive Full Service': Decimal('4999.00'),
            'Front Brake Pad Replacement': Decimal('2450.00'),
            'Complete Brake System Overhaul': Decimal('6500.00'),
            'OBD-II Computer Diagnostic Scan': Decimal('899.00'),
            'Battery & Alternator Health Check': Decimal('499.00'),
        }

        for s in Service.query.all():
            if s.name in service_inr_map:
                old_price = s.base_price
                s.base_price = service_inr_map[s.name]
                print(f"[Catalog Service] '{s.name}': {old_price} -> INR {s.base_price}")

        # 2. Update Seed Job Card Parts & Labour
        part_inr_map = {
            'OEM Front Ceramic Brake Pad Set': Decimal('2850.00'),
            '5W-30 Synthetic Motor Oil (5L)': Decimal('2400.00'),
            'Engine Oil Filter Cartridge': Decimal('450.00'),
        }

        for part in JobCardPart.query.all():
            if part.part_name in part_inr_map:
                old_unit = part.unit_price
                part.unit_price = part_inr_map[part.part_name]
                part.total_price = part.unit_price * part.quantity
                print(f"[JobCardPart] '{part.part_name}': Unit {old_unit} -> INR {part.unit_price} (Total: INR {part.total_price})")

        for jc in JobCard.query.all():
            old_labour = jc.labour_charge
            jc.labour_charge = Decimal('1500.00')
            print(f"[JobCard] #{jc.job_card_number} Labour: {old_labour} -> INR {jc.labour_charge}")

        # 3. Update Existing Seed Booking Services Snapshots
        for bs in BookingService.query.all():
            service = Service.query.get(bs.service_id)
            if service and service.name in service_inr_map:
                old_snap = bs.price_at_booking
                bs.price_at_booking = service_inr_map[service.name]
                print(f"[BookingService Snapshot] Booking #{bs.booking_id} for '{service.name}': {old_snap} -> INR {bs.price_at_booking}")

        db.session.commit()
        print("\nAll database records calibrated to Indian Rupee (INR) successfully.")

if __name__ == '__main__':
    calibrate_to_inr()
