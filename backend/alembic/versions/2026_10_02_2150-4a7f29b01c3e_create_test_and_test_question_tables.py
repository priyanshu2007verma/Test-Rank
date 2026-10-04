"""create_test_and_test_question_tables

Revision ID: 4a7f29b01c3e
Revises: 8d0cbcc8e28f
Create Date: 2026-10-02 21:50:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '4a7f29b01c3e'
down_revision: Union[str, None] = '8d0cbcc8e28f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'tests',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('title', sa.String(length=200), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('instructions', sa.Text(), nullable=True),
        sa.Column('subject', sa.String(length=100), nullable=False),
        sa.Column('topics', sa.String(length=255), nullable=True),
        sa.Column('difficulty', sa.String(length=20), server_default='MEDIUM', nullable=False),
        sa.Column('duration_minutes', sa.Integer(), nullable=False),
        sa.Column('max_marks', sa.Numeric(precision=6, scale=2), server_default='0.00', nullable=False),
        sa.Column('negative_marking', sa.Boolean(), server_default=sa.true(), nullable=False),
        sa.Column('default_negative_marks', sa.Numeric(precision=4, scale=2), server_default='1.00', nullable=False),
        sa.Column('allow_negative_total', sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column('question_count', sa.Integer(), server_default='0', nullable=False),
        sa.Column('attempt_limit', sa.Integer(), server_default='1', nullable=False),
        sa.Column('status', sa.String(length=20), server_default='DRAFT', nullable=False),
        sa.Column('result_visibility', sa.String(length=20), server_default='IMMEDIATE', nullable=False),
        sa.Column('ranking_visibility', sa.String(length=20), server_default='IMMEDIATE', nullable=False),
        sa.Column('start_time', sa.DateTime(timezone=True), nullable=True),
        sa.Column('end_time', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_by', sa.Uuid(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint('duration_minutes > 0', name='chk_tests_duration'),
        sa.CheckConstraint("status IN ('DRAFT', 'PUBLISHED', 'CLOSED')", name='chk_tests_status'),
        sa.CheckConstraint("result_visibility IN ('IMMEDIATE', 'DEFERRED')", name='chk_tests_result_vis'),
        sa.CheckConstraint("ranking_visibility IN ('IMMEDIATE', 'DEFERRED', 'NEVER')", name='chk_tests_ranking_vis'),
        sa.CheckConstraint("difficulty IN ('EASY', 'MEDIUM', 'HARD', 'MIXED')", name='chk_tests_difficulty'),
        sa.CheckConstraint('attempt_limit > 0', name='chk_tests_attempt_limit'),
        sa.CheckConstraint('default_negative_marks >= 0', name='chk_tests_default_neg_marks'),
        sa.CheckConstraint(
            '(start_time IS NULL AND end_time IS NULL) OR (start_time IS NULL) OR (end_time IS NULL) OR (start_time < end_time)',
            name='chk_tests_schedule'
        ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_tests_created_at'), 'tests', ['created_at'], unique=False)
    op.create_index(op.f('ix_tests_difficulty'), 'tests', ['difficulty'], unique=False)
    op.create_index(op.f('ix_tests_status'), 'tests', ['status'], unique=False)
    op.create_index(op.f('ix_tests_subject'), 'tests', ['subject'], unique=False)
    op.create_index('idx_tests_schedule', 'tests', ['start_time', 'end_time'], unique=False)

    op.create_table(
        'test_questions',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('test_id', sa.Uuid(), nullable=False),
        sa.Column('question_id', sa.Uuid(), nullable=False),
        sa.Column('sequence_order', sa.Integer(), nullable=False),
        sa.Column('override_marks', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('override_negative_marks', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['question_id'], ['questions.id'], name='fk_test_questions_question_id', ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['test_id'], ['tests.id'], name='fk_test_questions_test_id', ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('test_id', 'question_id', name='uq_test_questions_test_q'),
        sa.UniqueConstraint('test_id', 'sequence_order', name='uq_test_questions_test_seq'),
        sa.CheckConstraint('sequence_order > 0', name='chk_test_questions_seq'),
        sa.CheckConstraint('override_marks IS NULL OR override_marks > 0', name='chk_test_questions_override_marks'),
        sa.CheckConstraint('override_negative_marks IS NULL OR override_negative_marks >= 0', name='chk_test_questions_override_neg_marks')
    )
    op.create_index(op.f('ix_test_questions_question_id'), 'test_questions', ['question_id'], unique=False)
    op.create_index(op.f('ix_test_questions_test_id'), 'test_questions', ['test_id'], unique=False)
    op.create_index('idx_test_questions_test_seq', 'test_questions', ['test_id', 'sequence_order'], unique=False)


def downgrade() -> None:
    op.drop_index('idx_test_questions_test_seq', table_name='test_questions')
    op.drop_index(op.f('ix_test_questions_test_id'), table_name='test_questions')
    op.drop_index(op.f('ix_test_questions_question_id'), table_name='test_questions')
    op.drop_table('test_questions')

    op.drop_index('idx_tests_schedule', table_name='tests')
    op.drop_index(op.f('ix_tests_subject'), table_name='tests')
    op.drop_index(op.f('ix_tests_status'), table_name='tests')
    op.drop_index(op.f('ix_tests_difficulty'), table_name='tests')
    op.drop_index(op.f('ix_tests_created_at'), table_name='tests')
    op.drop_table('tests')
