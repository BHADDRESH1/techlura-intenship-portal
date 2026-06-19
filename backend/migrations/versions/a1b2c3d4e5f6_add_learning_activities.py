"""add_learning_activities

Revision ID: a1b2c3d4e5f6
Revises: 36877e971084
Create Date: 2026-06-19 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '36877e971084'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ---- module_assignments ----
    op.create_table(
        'module_assignments',
        sa.Column('id', sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('module_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('program_modules.id'), nullable=False),
        sa.Column('assignment_title', sa.String(), nullable=False),
        sa.Column('assignment_description', sa.Text(), nullable=True),
        sa.Column('assignment_type', sa.String(), nullable=False, server_default='Project'),
        sa.Column('instructions', sa.Text(), nullable=True),
        sa.Column('checklist', sa.Text(), nullable=True),
        sa.Column('expected_output', sa.Text(), nullable=True),
        sa.Column('reference_files', sa.Text(), nullable=True),
        sa.Column('maximum_marks', sa.Integer(), nullable=False, server_default='100'),
        sa.Column('weightage', sa.Float(), nullable=False, server_default='0.0'),
        sa.Column('due_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('submission_mode', sa.String(), nullable=False, server_default='Text Answer'),
        sa.Column('allowed_file_types', sa.String(), nullable=True),
        sa.Column('max_file_size_mb', sa.Integer(), nullable=False, server_default='10'),
        sa.Column('max_submission_files', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('allow_resubmission', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('max_attempts', sa.Integer(), nullable=False, server_default='3'),
        sa.Column('is_mandatory', sa.Boolean(), nullable=False, server_default='true'),
        sa.Column('display_order', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.Column('updated_by', sa.String(), nullable=True),
    )
    op.create_index('ix_module_assignments_id', 'module_assignments', ['id'])
    op.create_index('ix_module_assignments_module_id', 'module_assignments', ['module_id'])
    op.create_index('ix_module_assignments_deleted_at', 'module_assignments', ['deleted_at'])
    op.create_index('ix_module_assignments_created_at', 'module_assignments', ['created_at'])

    # ---- assignment_submissions ----
    op.create_table(
        'assignment_submissions',
        sa.Column('id', sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('assignment_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('module_assignments.id'), nullable=False),
        sa.Column('intern_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('submission_type', sa.String(), nullable=True),
        sa.Column('submission_url', sa.String(), nullable=True),
        sa.Column('text_answer', sa.Text(), nullable=True),
        sa.Column('remarks', sa.Text(), nullable=True),
        sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('reviewer_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('marks', sa.Integer(), nullable=True),
        sa.Column('feedback', sa.Text(), nullable=True),
        sa.Column('status', sa.String(), nullable=False, server_default='Pending'),
        sa.Column('attempt_number', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.Column('updated_by', sa.String(), nullable=True),
    )
    op.create_index('ix_assignment_submissions_id', 'assignment_submissions', ['id'])
    op.create_index('ix_assignment_submissions_assignment_id', 'assignment_submissions', ['assignment_id'])
    op.create_index('ix_assignment_submissions_intern_id', 'assignment_submissions', ['intern_id'])
    op.create_index('ix_assignment_submissions_status', 'assignment_submissions', ['status'])
    op.create_index('ix_assignment_submissions_deleted_at', 'assignment_submissions', ['deleted_at'])
    op.create_index('ix_assignment_submissions_created_at', 'assignment_submissions', ['created_at'])

    # ---- submission_comments ----
    op.create_table(
        'submission_comments',
        sa.Column('id', sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column('submission_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('assignment_submissions.id'), nullable=False),
        sa.Column('author_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('parent_id', sa.dialects.postgresql.UUID(as_uuid=True), sa.ForeignKey('submission_comments.id'), nullable=True),
        sa.Column('comment_text', sa.Text(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_by', sa.String(), nullable=True),
        sa.Column('updated_by', sa.String(), nullable=True),
    )
    op.create_index('ix_submission_comments_id', 'submission_comments', ['id'])
    op.create_index('ix_submission_comments_submission_id', 'submission_comments', ['submission_id'])
    op.create_index('ix_submission_comments_parent_id', 'submission_comments', ['parent_id'])
    op.create_index('ix_submission_comments_deleted_at', 'submission_comments', ['deleted_at'])
    op.create_index('ix_submission_comments_created_at', 'submission_comments', ['created_at'])

    # ---- applications.ready_for_certificate ----
    op.add_column('applications', sa.Column('ready_for_certificate', sa.Boolean(), nullable=False, server_default='false'))


def downgrade() -> None:
    op.drop_column('applications', 'ready_for_certificate')
    op.drop_table('submission_comments')
    op.drop_table('assignment_submissions')
    op.drop_table('module_assignments')
