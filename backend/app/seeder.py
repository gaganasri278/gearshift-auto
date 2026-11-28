"""
Idempotent Database Catalog Seeder for GearShift Auto.
Safely populates or verifies standard automotive service categories and packages
without duplicating records, overwriting existing packages, or modifying user data.
"""
from decimal import Decimal
from .extensions import db
from .models.service import ServiceCategory, Service

STANDARD_CATALOG_DATA = [
    {
        'name': 'Periodic Maintenance Service',
        'description': 'Scheduled vehicle maintenance, fluid changes, and multi-point inspections.',
        'icon_name': 'Wrench',
        'services': [
            {
                'name': 'Basic General Service',
                'description': 'Engine oil top-up, oil filter replacement, and 25-point vehicle safety check.',
                'base_price': Decimal('1499.00'),
                'estimated_hours': Decimal('1.5'),
            },
            {
                'name': 'Comprehensive Full Service',
                'description': 'Engine oil change, all filters replaced, spark plugs inspection, coolant flush, and 50-point check.',
                'base_price': Decimal('4999.00'),
                'estimated_hours': Decimal('3.0'),
            },
        ],
    },
    {
        'name': 'Brake & Suspension Systems',
        'description': 'Brake pads, rotor resurfacing, shock absorbers, and steering alignment.',
        'icon_name': 'ShieldCheck',
        'services': [
            {
                'name': 'Front Brake Pad Replacement',
                'description': 'OEM grade front brake pad installation and caliper servicing.',
                'base_price': Decimal('2450.00'),
                'estimated_hours': Decimal('1.5'),
            },
            {
                'name': 'Complete Brake System Overhaul',
                'description': 'Front and rear pads, fluid flush, and rotor inspection.',
                'base_price': Decimal('6500.00'),
                'estimated_hours': Decimal('2.5'),
            },
        ],
    },
    {
        'name': 'Diagnostics & Electrical',
        'description': 'OBD-II computer diagnostics, battery health testing, and wiring repair.',
        'icon_name': 'Activity',
        'services': [
            {
                'name': 'OBD-II Computer Diagnostic Scan',
                'description': 'Full electronic systems diagnostic scan with error code report.',
                'base_price': Decimal('899.00'),
                'estimated_hours': Decimal('1.0'),
            },
            {
                'name': 'Battery & Alternator Health Check',
                'description': 'Load testing, terminal cleaning, and charging system inspection.',
                'base_price': Decimal('499.00'),
                'estimated_hours': Decimal('0.5'),
            },
        ],
    },
]


def seed_catalog_data(verbose=False, logger_func=None):
    """
    Safely and idempotently populates standard service categories and service packages.

    Guarantees:
    - Never deletes any data.
    - Matches categories by unique name.
    - Matches services by (category_id, name).
    - If a category or service exists, it is preserved without modification.
    - Fully idempotent: can be executed repeatedly on existing production databases.
    """
    log = logger_func if logger_func else (print if verbose else lambda msg: None)

    stats = {
        'categories_created': 0,
        'categories_existing': 0,
        'services_created': 0,
        'services_existing': 0,
    }

    try:
        for cat_spec in STANDARD_CATALOG_DATA:
            cat_name = cat_spec['name']
            category = ServiceCategory.query.filter_by(name=cat_name).first()

            if not category:
                category = ServiceCategory(
                    name=cat_name,
                    description=cat_spec.get('description'),
                    icon_name=cat_spec.get('icon_name'),
                    is_active=True,
                )
                db.session.add(category)
                db.session.flush()  # Populate category.id for FK assignment
                stats['categories_created'] += 1
                log(f"  [+] Created Category: '{category.name}' (ID: {category.id})")
            else:
                stats['categories_existing'] += 1
                log(f"  [=] Existing Category: '{category.name}' (ID: {category.id})")

            for svc_spec in cat_spec.get('services', []):
                svc_name = svc_spec['name']
                service = Service.query.filter_by(
                    category_id=category.id,
                    name=svc_name
                ).first()

                if not service:
                    service = Service(
                        category_id=category.id,
                        name=svc_name,
                        description=svc_spec.get('description'),
                        base_price=svc_spec.get('base_price'),
                        estimated_hours=svc_spec.get('estimated_hours', Decimal('1.0')),
                        is_active=True,
                    )
                    db.session.add(service)
                    stats['services_created'] += 1
                    log(f"      [+] Created Service: '{service.name}' - Base Price: INR {service.base_price}")
                else:
                    stats['services_existing'] += 1
                    log(f"      [=] Existing Service: '{service.name}' (ID: {service.id}) - Preserved")

        db.session.commit()
        return stats
    except Exception as exc:
        db.session.rollback()
        log(f"  [!] Database error during catalog seeding: {exc}. Transaction rolled back.")
        raise
