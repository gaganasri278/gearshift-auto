import os
import click
from flask.cli import with_appcontext
from .extensions import db
from .models.user import User
from .seeder import seed_catalog_data


@click.command('seed-admin')
@click.option('--email', default=None, help='Admin email address')
@click.option('--password', default=None, help='Admin password (prefer INITIAL_ADMIN_PASSWORD env var)')
@click.option('--name', default=None, help='Admin full name')
@click.option('--phone', default=None, help='Admin phone number')
@with_appcontext
def seed_admin_command(email, password, name, phone):
    """Securely creates or verifies the initial Administrator account."""
    is_production = os.getenv('FLASK_ENV') == 'production'

    admin_email = (email or os.getenv('INITIAL_ADMIN_EMAIL') or '').strip().lower()
    admin_password = password or os.getenv('INITIAL_ADMIN_PASSWORD') or ''
    admin_name = (name or os.getenv('INITIAL_ADMIN_NAME') or ('Workshop Administrator' if not is_production else '')).strip()
    admin_phone = (phone or os.getenv('INITIAL_ADMIN_PHONE') or ('+1-555-0199' if not is_production else '')).strip()

    # In production, require email and password explicitly with no defaults
    if not admin_email:
        raise click.ClickException(
            "INITIAL_ADMIN_EMAIL is required but unset." if is_production
            else "Administrator email is required. Please set INITIAL_ADMIN_EMAIL or pass --email."
        )

    if '@' not in admin_email or len(admin_email) < 5:
        raise click.ClickException(f"Invalid administrator email address format: '{admin_email}'.")

    if not admin_password:
        raise click.ClickException(
            "INITIAL_ADMIN_PASSWORD is required but unset." if is_production
            else "Administrator password is required. Please set INITIAL_ADMIN_PASSWORD."
        )

    if len(admin_password) < 8:
        raise click.ClickException("Administrator password must be at least 8 characters long.")

    if not admin_name or len(admin_name) < 2:
        raise click.ClickException("Administrator full name must be at least 2 characters long.")

    if not admin_phone or len(admin_phone) < 7:
        raise click.ClickException("Administrator phone number must be at least 7 characters long.")

    # Check whether the email already belongs to an existing account
    existing_user = User.query.filter_by(email=admin_email).first()
    if existing_user:
        if existing_user.role == 'admin':
            click.echo(f"Administrator with email '{admin_email}' already exists (ID: {existing_user.id}). Skipping.")
            return
        else:
            raise click.ClickException(
                f"Account with email '{admin_email}' already exists with role '{existing_user.role}'. "
                "Cannot overwrite or convert an existing non-admin user to administrator."
            )

    try:
        admin = User(
            email=admin_email,
            full_name=admin_name,
            phone=admin_phone,
            role='admin',
            is_active=True
        )
        admin.set_password(admin_password)

        db.session.add(admin)
        db.session.commit()
        click.echo(f"Initial Administrator account created successfully for: {admin_email} (Password securely stored).")
    except Exception as exc:
        db.session.rollback()
        raise click.ClickException(f"Database error during administrator provisioning: {str(exc)}")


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
