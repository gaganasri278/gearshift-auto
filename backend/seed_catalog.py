"""
Standalone execution entrypoint for seeding the GearShift Auto catalog.
Can be executed in the Render Web Service Shell tab via:
    python seed_catalog.py
or
    flask seed-catalog
or
    flask seed-db
"""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app import create_app
from app.seeder import seed_catalog_data

if __name__ == '__main__':
    env_name = os.getenv('FLASK_ENV', 'development')
    app = create_app(env_name)
    with app.app_context():
        print(f"Executing idempotent catalog seeding in '{env_name}' environment...")
        stats = seed_catalog_data(verbose=True)
        print(
            f"\nSeeding completed successfully:\n"
            f"  - Categories created:  {stats['categories_created']}\n"
            f"  - Categories existing: {stats['categories_existing']}\n"
            f"  - Services created:    {stats['services_created']}\n"
            f"  - Services existing:   {stats['services_existing']}\n"
        )
