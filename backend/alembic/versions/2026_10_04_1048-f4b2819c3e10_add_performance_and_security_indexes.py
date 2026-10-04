"""add_performance_and_security_indexes

Revision ID: f4b2819c3e10
Revises: e3d489b70f21
Create Date: 2026-10-04 10:48:00.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'f4b2819c3e10'
down_revision: Union[str, None] = 'e3d489b70f21'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Composite index for candidate attempt lookups
    with op.batch_alter_table('attempts') as batch_op:
        batch_op.create_index('ix_attempts_student_test', ['student_id', 'test_id'])

    # 2. Composite index for test results and leaderboard sorting
    with op.batch_alter_table('results') as batch_op:
        batch_op.create_index('ix_results_test_score', ['test_id', 'total_score'])

    # 3. Composite index for audit logs filtered by target and timestamp
    with op.batch_alter_table('audit_logs') as batch_op:
        batch_op.create_index('ix_audit_logs_created_target', ['created_at', 'target_id'])


def downgrade() -> None:
    with op.batch_alter_table('audit_logs') as batch_op:
        batch_op.drop_index('ix_audit_logs_created_target')

    with op.batch_alter_table('results') as batch_op:
        batch_op.drop_index('ix_results_test_score')

    with op.batch_alter_table('attempts') as batch_op:
        batch_op.drop_index('ix_attempts_student_test')
