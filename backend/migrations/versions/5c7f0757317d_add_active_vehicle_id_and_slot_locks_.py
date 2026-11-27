"""Add active_vehicle_id and slot_locks for concurrency and cancellation

Revision ID: 5c7f0757317d
Revises: 9ac15a2555f2
Create Date: 2026-11-27 18:16:34.412252

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '5c7f0757317d'
down_revision = '9ac15a2555f2'
branch_labels = None
depends_on = None


def upgrade():
    # 1. Create slot_locks table for pessimistic locking
    op.create_table('slot_locks',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('slot_date', sa.Date(), nullable=False),
        sa.Column('slot_name', sa.String(length=20), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('slot_date', 'slot_name', name='uq_slot_date_name')
    )
    with op.batch_alter_table('slot_locks', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_slot_locks_slot_date'), ['slot_date'], unique=False)
        batch_op.create_index(batch_op.f('ix_slot_locks_slot_name'), ['slot_name'], unique=False)

    # 2. Add active_vehicle_id and slot_sequence columns to bookings, drop old constraint
    with op.batch_alter_table('bookings', schema=None) as batch_op:
        batch_op.add_column(sa.Column('active_vehicle_id', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('slot_sequence', sa.Integer(), nullable=True))
        batch_op.drop_constraint('uq_vehicle_date_slot', type_='unique')

    # 3. Data Migration: Backfill existing data for compatibility
    bind = op.get_bind()

    # Backfill active_vehicle_id: only active bookings retain vehicle_id; cancelled/rejected become NULL
    bind.execute(sa.text("""
        UPDATE bookings 
        SET active_vehicle_id = vehicle_id 
        WHERE status NOT IN ('cancelled', 'rejected')
    """))
    bind.execute(sa.text("""
        UPDATE bookings 
        SET active_vehicle_id = NULL 
        WHERE status IN ('cancelled', 'rejected')
    """))

    # Backfill slot_sequence: assign sequential 1..N numbers to active bookings grouped by (date, slot)
    rows = bind.execute(sa.text("""
        SELECT id, scheduled_date, scheduled_slot 
        FROM bookings 
        WHERE status NOT IN ('cancelled', 'rejected') 
        ORDER BY scheduled_date, scheduled_slot, id
    """)).fetchall()

    slot_counts = {}
    for row in rows:
        b_id, s_date, s_slot = row[0], row[1], row[2]
        key = (str(s_date), s_slot)
        seq = slot_counts.get(key, 0) + 1
        slot_counts[key] = seq
        bind.execute(
            sa.text("UPDATE bookings SET slot_sequence = :seq WHERE id = :id"),
            {"seq": seq, "id": b_id}
        )

    # 4. Create indexes and unique constraints on bookings
    with op.batch_alter_table('bookings', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_bookings_active_vehicle_id'), ['active_vehicle_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_bookings_slot_sequence'), ['slot_sequence'], unique=False)
        batch_op.create_unique_constraint('uq_active_vehicle_date_slot', ['active_vehicle_id', 'scheduled_date', 'scheduled_slot'])
        batch_op.create_unique_constraint('uq_slot_capacity_sequence', ['scheduled_date', 'scheduled_slot', 'slot_sequence'])


def downgrade():
    with op.batch_alter_table('bookings', schema=None) as batch_op:
        batch_op.drop_constraint('uq_slot_capacity_sequence', type_='unique')
        batch_op.drop_constraint('uq_active_vehicle_date_slot', type_='unique')
        batch_op.drop_index(batch_op.f('ix_bookings_slot_sequence'))
        batch_op.drop_index(batch_op.f('ix_bookings_active_vehicle_id'))
        batch_op.create_unique_constraint('uq_vehicle_date_slot', ['vehicle_id', 'scheduled_date', 'scheduled_slot'])
        batch_op.drop_column('slot_sequence')
        batch_op.drop_column('active_vehicle_id')

    with op.batch_alter_table('slot_locks', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_slot_locks_slot_name'))
        batch_op.drop_index(batch_op.f('ix_slot_locks_slot_date'))

    op.drop_table('slot_locks')
