"""create_pools_attempt_questions_and_notifications

Revision ID: e3d489b70f21
Revises: 9c2f581e7d0a
Create Date: 2026-10-03 16:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e3d489b70f21'
down_revision: Union[str, None] = '9c2f581e7d0a'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Alter tests table to add randomize_questions and has_pools
    with op.batch_alter_table('tests') as batch_op:
        batch_op.add_column(sa.Column('randomize_questions', sa.Boolean(), server_default=sa.false(), nullable=False))
        batch_op.add_column(sa.Column('has_pools', sa.Boolean(), server_default=sa.false(), nullable=False))

    # 2. Alter attempts table to add random_seed
    with op.batch_alter_table('attempts') as batch_op:
        batch_op.add_column(sa.Column('random_seed', sa.Integer(), nullable=True))

    # 3. Create test_pools table
    op.create_table(
        'test_pools',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('test_id', sa.Uuid(), nullable=False),
        sa.Column('name', sa.String(length=100), nullable=False),
        sa.Column('subject', sa.String(length=100), nullable=False),
        sa.Column('topic', sa.String(length=100), nullable=True),
        sa.Column('difficulty', sa.String(length=20), nullable=True),
        sa.Column('tags', sa.String(length=255), nullable=True),
        sa.Column('select_count', sa.Integer(), nullable=False),
        sa.Column('sequence_order', sa.Integer(), nullable=False),
        sa.Column('marks_per_question', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('negative_marks_per_question', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['test_id'], ['tests.id'], name='fk_test_pools_test_id', ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id', name='pk_test_pools'),
        sa.UniqueConstraint('test_id', 'sequence_order', name='uq_test_pools_test_seq'),
        sa.CheckConstraint('select_count > 0', name='chk_test_pools_select_count'),
        sa.CheckConstraint('sequence_order > 0', name='chk_test_pools_seq'),
        sa.CheckConstraint("difficulty IS NULL OR difficulty IN ('EASY', 'MEDIUM', 'HARD')", name='chk_test_pools_diff')
    )
    op.create_index('idx_test_pools_test_seq', 'test_pools', ['test_id', 'sequence_order'], unique=False)
    op.create_index('idx_test_pools_subject', 'test_pools', ['subject'], unique=False)

    # 4. Create attempt_questions table
    op.create_table(
        'attempt_questions',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('attempt_id', sa.Uuid(), nullable=False),
        sa.Column('question_id', sa.Uuid(), nullable=False),
        sa.Column('sequence_order', sa.Integer(), nullable=False),
        sa.Column('override_marks', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('override_negative_marks', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('pool_id', sa.Uuid(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['attempt_id'], ['attempts.id'], name='fk_attempt_questions_attempt_id', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['question_id'], ['questions.id'], name='fk_attempt_questions_question_id', ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['pool_id'], ['test_pools.id'], name='fk_attempt_questions_pool_id', ondelete='SET NULL'),
        sa.PrimaryKeyConstraint('id', name='pk_attempt_questions'),
        sa.UniqueConstraint('attempt_id', 'question_id', name='uq_attempt_questions_att_q'),
        sa.UniqueConstraint('attempt_id', 'sequence_order', name='uq_attempt_questions_att_seq'),
        sa.CheckConstraint('sequence_order > 0', name='chk_attempt_questions_seq'),
        sa.CheckConstraint('override_marks IS NULL OR override_marks > 0', name='chk_attempt_questions_override_marks'),
        sa.CheckConstraint('override_negative_marks IS NULL OR override_negative_marks >= 0', name='chk_attempt_questions_override_neg_marks')
    )
    op.create_index('idx_attempt_questions_att_seq', 'attempt_questions', ['attempt_id', 'sequence_order'], unique=False)
    op.create_index('idx_attempt_questions_q', 'attempt_questions', ['question_id'], unique=False)

    # 5. Create notifications table
    op.create_table(
        'notifications',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Uuid(), nullable=False),
        sa.Column('type', sa.String(length=50), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('message', sa.Text(), nullable=False),
        sa.Column('is_read', sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column('related_entity_type', sa.String(length=50), nullable=True),
        sa.Column('related_entity_id', sa.Uuid(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name='fk_notifications_user_id', ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id', name='pk_notifications')
    )
    op.create_index('idx_notifications_user_read', 'notifications', ['user_id', 'is_read'], unique=False)
    op.create_index('idx_notifications_user_created', 'notifications', ['user_id', 'created_at'], unique=False)


def downgrade() -> None:
    # Drop notifications
    op.drop_index('idx_notifications_user_created', table_name='notifications')
    op.drop_index('idx_notifications_user_read', table_name='notifications')
    op.drop_table('notifications')

    # Drop attempt_questions
    op.drop_index('idx_attempt_questions_q', table_name='attempt_questions')
    op.drop_index('idx_attempt_questions_att_seq', table_name='attempt_questions')
    op.drop_table('attempt_questions')

    # Drop test_pools
    op.drop_index('idx_test_pools_subject', table_name='test_pools')
    op.drop_index('idx_test_pools_test_seq', table_name='test_pools')
    op.drop_table('test_pools')

    # Alter attempts table
    with op.batch_alter_table('attempts') as batch_op:
        batch_op.drop_column('random_seed')

    # Alter tests table
    with op.batch_alter_table('tests') as batch_op:
        batch_op.drop_column('has_pools')
        batch_op.drop_column('randomize_questions')
