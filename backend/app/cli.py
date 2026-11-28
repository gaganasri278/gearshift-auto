import os
import click
from flask.cli import with_appcontext
from .extensions import db
from .models.user import User
from .seeder import seed_catalog_data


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
    """Seeds standard automotive service categories and base services idempotently."""
    click.echo("Seeding standard service catalog...")
    stats = seed_catalog_data(verbose=True, logger_func=click.echo)
    click.echo(
        f"Service catalog seeding complete: "
        f"{stats['categories_created']} categories created ({stats['categories_existing']} existing), "
        f"{stats['services_created']} services created ({stats['services_existing']} existing)."
    )


@click.command('seed-db')
@with_appcontext
def seed_db_command():
    """Alias for seed-catalog: idempotently populates automotive service catalog."""
    click.echo("Running database catalog seed (seed-db)...")
    stats = seed_catalog_data(verbose=True, logger_func=click.echo)
    click.echo(
        f"Database catalog seed complete: "
        f"{stats['categories_created']} categories created ({stats['categories_existing']} existing), "
        f"{stats['services_created']} services created ({stats['services_existing']} existing)."
    )


def register_cli_commands(app):
    """Registers custom CLI commands with the Flask application."""
    app.cli.add_command(seed_admin_command)
    app.cli.add_command(seed_catalog_command)
    app.cli.add_command(seed_db_command)
