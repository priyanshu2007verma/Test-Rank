"""create_attempts_answers_and_results_tables

Revision ID: 9c2f581e7d0a
Revises: 4a7f29b01c3e
Create Date: 2026-10-03 07:55:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB


# revision identifiers, used by Alembic.
revision: str = '9c2f581e7d0a'
down_revision: Union[str, None] = '4a7f29b01c3e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create attempts table
    op.create_table(
        'attempts',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('test_id', sa.Uuid(), nullable=False),
        sa.Column('attempt_number', sa.Integer(), server_default='1', nullable=False),
        sa.Column('status', sa.String(length=20), server_default='IN_PROGRESS', nullable=False),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('score', sa.Numeric(precision=6, scale=2), nullable=True),
        sa.Column('percentage', sa.Numeric(precision=5, scale=2), nullable=True),
        sa.Column('telemetry_metadata', sa.JSON().with_variant(JSONB, 'postgresql'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_attempts_student_id', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['test_id'], ['tests.id'], name='fk_attempts_test_id', ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id', name='pk_attempts'),
        sa.UniqueConstraint('student_id', 'test_id', 'attempt_number', name='uq_attempts_student_test_num'),
        sa.CheckConstraint(
            "status IN ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'EXPIRED', 'VOIDED')",
            name='chk_attempts_status'
        ),
        sa.CheckConstraint('expires_at > started_at', name='chk_attempts_expiry')
    )
    op.create_index('idx_attempts_student_status', 'attempts', ['student_id', 'status'], unique=False)
    op.create_index('idx_attempts_test_status', 'attempts', ['test_id', 'status'], unique=False)
    op.create_index('idx_attempts_status', 'attempts', ['status'], unique=False)

    # 2. Create attempt_answers table
    op.create_table(
        'attempt_answers',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('attempt_id', sa.Uuid(), nullable=False),
        sa.Column('question_id', sa.Uuid(), nullable=False),
        sa.Column('selected_answer', sa.String(length=1), nullable=True),
        sa.Column('is_marked_for_review', sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column('answered_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['attempt_id'], ['attempts.id'], name='fk_attempt_answers_attempt_id', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['question_id'], ['questions.id'], name='fk_attempt_answers_question_id', ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id', name='pk_attempt_answers'),
        sa.UniqueConstraint('attempt_id', 'question_id', name='uq_attempt_answers_att_q'),
        sa.CheckConstraint(
            "selected_answer IS NULL OR selected_answer IN ('A', 'B', 'C', 'D')",
            name='chk_attempt_answers_choice'
        )
    )
    op.create_index('idx_attempt_answers_att', 'attempt_answers', ['attempt_id'], unique=False)
    op.create_index('idx_attempt_answers_q', 'attempt_answers', ['question_id'], unique=False)

    # 3. Create results table
    op.create_table(
        'results',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('attempt_id', sa.Uuid(), nullable=False),
        sa.Column('student_id', sa.Uuid(), nullable=False),
        sa.Column('test_id', sa.Uuid(), nullable=False),
        sa.Column('total_score', sa.Numeric(precision=6, scale=2), server_default='0.00', nullable=False),
        sa.Column('max_score', sa.Numeric(precision=6, scale=2), server_default='0.00', nullable=False),
        sa.Column('percentage', sa.Numeric(precision=5, scale=2), server_default='0.00', nullable=False),
        sa.Column('correct_count', sa.Integer(), server_default='0', nullable=False),
        sa.Column('incorrect_count', sa.Integer(), server_default='0', nullable=False),
        sa.Column('unanswered_count', sa.Integer(), server_default='0', nullable=False),
        sa.Column('time_taken_seconds', sa.Integer(), server_default='0', nullable=False),
        sa.Column('score_breakdown', sa.JSON().with_variant(JSONB, 'postgresql'), nullable=True),
        sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['attempt_id'], ['attempts.id'], name='fk_results_attempt_id', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['student_id'], ['students.id'], name='fk_results_student_id', ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['test_id'], ['tests.id'], name='fk_results_test_id', ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id', name='pk_results'),
        sa.UniqueConstraint('attempt_id', name='uq_results_attempt_id'),
        sa.CheckConstraint(
            'correct_count >= 0 AND incorrect_count >= 0 AND unanswered_count >= 0',
            name='chk_results_counts'
        ),
        sa.CheckConstraint(
            'percentage >= 0.00 AND percentage <= 100.00',
            name='chk_results_percentage'
        )
    )
    op.create_index('idx_results_student_id', 'results', ['student_id'], unique=False)
    op.create_index('idx_results_test_id', 'results', ['test_id'], unique=False)


def downgrade() -> None:
    op.drop_index('idx_results_test_id', table_name='results')
    op.drop_index('idx_results_student_id', table_name='results')
    op.drop_table('results')

    op.drop_index('idx_attempt_answers_q', table_name='attempt_answers')
    op.drop_index('idx_attempt_answers_att', table_name='attempt_answers')
    op.drop_table('attempt_answers')

    op.drop_index('idx_attempts_status', table_name='attempts')
    op.drop_index('idx_attempts_test_status', table_name='attempts')
    op.drop_index('idx_attempts_student_status', table_name='attempts')
    op.drop_table('attempts')
