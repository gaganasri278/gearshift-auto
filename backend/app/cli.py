import os
import click
from flask.cli import with_appcontext
from .extensions import db
from .models.user import User
from .models.service import ServiceCategory, Service


@click.command('seed-admin')
@click.option('--email', default=None, help='Admin email address')
@click.option('--password', default=None, help='Admin password')
@click.option('--name', default=None, help='Admin full name')
@click.option('--phone', default=None, help='Admin phone number')
@with_appcontext
def seed_admin_command(email, password, name, phone):
    """Securely creates or verifies the initial Administrator account."""
    admin_email = email or os.getenv('INITIAL_ADMIN_EMAIL', 'admin@gearshift.com')
    admin_password = password or os.getenv('INITIAL_ADMIN_PASSWORD', 'AdminSecure@2026')
    admin_name = name or os.getenv('INITIAL_ADMIN_NAME', 'Workshop Administrator')
    admin_phone = phone or os.getenv('INITIAL_ADMIN_PHONE', '+1-555-0199')

    existing_admin = User.query.filter_by(email=admin_email.lower()).first()
    if existing_admin:
        click.echo(f"Administrator with email '{admin_email}' already exists (ID: {existing_admin.id}).")
        return

    admin = User(
        email=admin_email.lower(),
        full_name=admin_name,
        phone=admin_phone,
        role='admin',
        is_active=True
    )
    admin.set_password(admin_password)

    db.session.add(admin)
    db.session.commit()
    click.echo(f"Initial Administrator account created successfully for: {admin_email} (Password securely stored).")


@click.command('seed-catalog')
@with_appcontext
def seed_catalog_command():
    """Seeds standard automotive service categories and base services."""
    if ServiceCategory.query.count() > 0:
        click.echo("Service catalog already initialized. Skipping.")
        return

    categories_data = [
        {
            'name': 'Periodic Maintenance Service',
            'description': 'Scheduled vehicle maintenance, fluid changes, and multi-point inspections.',
            'icon_name': 'Wrench',
            'services': [
                {'name': 'Basic General Service', 'desc': 'Engine oil top-up, oil filter replacement, and 25-point vehicle safety check.', 'price': 1499.00, 'hours': 1.5},
                {'name': 'Comprehensive Full Service', 'desc': 'Engine oil change, all filters replaced, spark plugs inspection, coolant flush, and 50-point check.', 'price': 4999.00, 'hours': 3.0},
            ]
        },
        {
            'name': 'Brake & Suspension Systems',
            'description': 'Brake pads, rotor resurfacing, shock absorbers, and steering alignment.',
            'icon_name': 'ShieldCheck',
            'services': [
                {'name': 'Front Brake Pad Replacement', 'desc': 'OEM grade front brake pad installation and caliper servicing.', 'price': 2450.00, 'hours': 1.5},
                {'name': 'Complete Brake System Overhaul', 'desc': 'Front and rear pads, fluid flush, and rotor inspection.', 'price': 6500.00, 'hours': 2.5},
            ]
        },
        {
            'name': 'Diagnostics & Electrical',
            'description': 'OBD-II computer diagnostics, battery health testing, and wiring repair.',
            'icon_name': 'Activity',
            'services': [
                {'name': 'OBD-II Computer Diagnostic Scan', 'desc': 'Full electronic systems diagnostic scan with error code report.', 'price': 899.00, 'hours': 1.0},
                {'name': 'Battery & Alternator Health Check', 'desc': 'Load testing, terminal cleaning, and charging system inspection.', 'price': 499.00, 'hours': 0.5},
            ]
        }
    ]

    for cat_data in categories_data:
        services = cat_data.pop('services')
        category = ServiceCategory(**cat_data)
        db.session.add(category)
        db.session.flush() # Populate category.id

        for s_data in services:
            service = Service(
                category_id=category.id,
                name=s_data['name'],
                description=s_data['desc'],
                base_price=s_data['price'],
                estimated_hours=s_data['hours'],
                is_active=True
            )
            db.session.add(service)

    db.session.commit()
    click.echo("Default automotive service catalog seeded successfully.")


def register_cli_commands(app):
    """Registers custom CLI commands with the Flask application."""
    app.cli.add_command(seed_admin_command)
    app.cli.add_command(seed_catalog_command)
