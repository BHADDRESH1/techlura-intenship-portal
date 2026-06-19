from sqlalchemy import select, func, or_, desc, asc, and_
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Tuple, Optional
from uuid import UUID

from models.module_assignment import ModuleAssignment
from models.assignment_submission import AssignmentSubmission
from models.submission_comment import SubmissionComment
from schemas.module_assignment import (
    ModuleAssignmentCreate, ModuleAssignmentUpdate,
    AssignmentSubmissionCreate, AssignmentSubmissionDraft,
    SubmissionCommentCreate,
)
from repositories.base import BaseRepository


# ─────────────────────────────────────────────
# Learning Activity Repository
# ─────────────────────────────────────────────

class ModuleAssignmentRepository(
    BaseRepository[ModuleAssignment, ModuleAssignmentCreate, ModuleAssignmentUpdate]
):
    async def get_with_relations(
        self, db: AsyncSession, id: UUID, include_deleted: bool = False
    ) -> Optional[ModuleAssignment]:
        stmt = (
            select(ModuleAssignment)
            .options(
                selectinload(ModuleAssignment.module),
                selectinload(ModuleAssignment.submissions).selectinload(AssignmentSubmission.intern),
            )
            .where(ModuleAssignment.id == id)
        )
        if not include_deleted:
            stmt = stmt.where(ModuleAssignment.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_activities(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        search: Optional[str] = None,
        module_id: Optional[UUID] = None,
        assignment_type: Optional[str] = None,
        is_mandatory: Optional[bool] = None,
        include_deleted: bool = False,
    ) -> Tuple[List[ModuleAssignment], int, int, int, int]:
        count_stmt = select(func.count(ModuleAssignment.id))
        select_stmt = select(ModuleAssignment).options(
            selectinload(ModuleAssignment.module),
        )

        if not include_deleted:
            count_stmt = count_stmt.where(ModuleAssignment.deleted_at.is_(None))
            select_stmt = select_stmt.where(ModuleAssignment.deleted_at.is_(None))

        if module_id:
            count_stmt = count_stmt.where(ModuleAssignment.module_id == module_id)
            select_stmt = select_stmt.where(ModuleAssignment.module_id == module_id)

        if assignment_type:
            count_stmt = count_stmt.where(ModuleAssignment.assignment_type == assignment_type)
            select_stmt = select_stmt.where(ModuleAssignment.assignment_type == assignment_type)

        if is_mandatory is not None:
            count_stmt = count_stmt.where(ModuleAssignment.is_mandatory == is_mandatory)
            select_stmt = select_stmt.where(ModuleAssignment.is_mandatory == is_mandatory)

        if search:
            cond = or_(
                ModuleAssignment.assignment_title.ilike(f"%{search}%"),
                ModuleAssignment.assignment_description.ilike(f"%{search}%"),
            )
            count_stmt = count_stmt.where(cond)
            select_stmt = select_stmt.where(cond)

        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        select_stmt = select_stmt.order_by(
            asc(ModuleAssignment.display_order), asc(ModuleAssignment.created_at)
        )
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()
        return list(items), total, page, total_pages, limit

    async def count_submissions(self, db: AsyncSession, activity_id: UUID) -> int:
        stmt = select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.deleted_at.is_(None),
        )
        res = await db.execute(stmt)
        return res.scalar() or 0

    async def count_approved(self, db: AsyncSession, activity_id: UUID) -> int:
        stmt = select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.status == "Approved",
            AssignmentSubmission.deleted_at.is_(None),
        )
        res = await db.execute(stmt)
        return res.scalar() or 0


# ─────────────────────────────────────────────
# Submission Repository
# ─────────────────────────────────────────────

class AssignmentSubmissionRepository(
    BaseRepository[AssignmentSubmission, AssignmentSubmissionCreate, AssignmentSubmissionDraft]
):
    async def get_with_relations(
        self, db: AsyncSession, id: UUID
    ) -> Optional[AssignmentSubmission]:
        stmt = (
            select(AssignmentSubmission)
            .options(
                selectinload(AssignmentSubmission.assignment),
                selectinload(AssignmentSubmission.intern),
                selectinload(AssignmentSubmission.reviewer),
                selectinload(AssignmentSubmission.comments)
                .selectinload(SubmissionComment.author),
                selectinload(AssignmentSubmission.comments)
                .selectinload(SubmissionComment.replies)
                .selectinload(SubmissionComment.author),
            )
            .where(
                AssignmentSubmission.id == id,
                AssignmentSubmission.deleted_at.is_(None),
            )
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_submissions(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        assignment_id: Optional[UUID] = None,
        intern_id: Optional[UUID] = None,
        status: Optional[str] = None,
        reviewer_id: Optional[UUID] = None,
        include_deleted: bool = False,
    ) -> Tuple[List[AssignmentSubmission], int, int, int, int]:
        count_stmt = select(func.count(AssignmentSubmission.id))
        select_stmt = select(AssignmentSubmission).options(
            selectinload(AssignmentSubmission.intern),
            selectinload(AssignmentSubmission.reviewer),
            selectinload(AssignmentSubmission.assignment),
        )

        if not include_deleted:
            count_stmt = count_stmt.where(AssignmentSubmission.deleted_at.is_(None))
            select_stmt = select_stmt.where(AssignmentSubmission.deleted_at.is_(None))

        if assignment_id:
            count_stmt = count_stmt.where(AssignmentSubmission.assignment_id == assignment_id)
            select_stmt = select_stmt.where(AssignmentSubmission.assignment_id == assignment_id)

        if intern_id:
            count_stmt = count_stmt.where(AssignmentSubmission.intern_id == intern_id)
            select_stmt = select_stmt.where(AssignmentSubmission.intern_id == intern_id)

        if status:
            count_stmt = count_stmt.where(AssignmentSubmission.status == status)
            select_stmt = select_stmt.where(AssignmentSubmission.status == status)

        if reviewer_id:
            count_stmt = count_stmt.where(AssignmentSubmission.reviewer_id == reviewer_id)
            select_stmt = select_stmt.where(AssignmentSubmission.reviewer_id == reviewer_id)

        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        select_stmt = select_stmt.order_by(desc(AssignmentSubmission.created_at))
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()
        return list(items), total, page, total_pages, limit

    async def get_latest_attempt(
        self, db: AsyncSession, assignment_id: UUID, intern_id: UUID
    ) -> Optional[AssignmentSubmission]:
        """Returns the most recent non-deleted submission for this intern."""
        stmt = (
            select(AssignmentSubmission)
            .where(
                AssignmentSubmission.assignment_id == assignment_id,
                AssignmentSubmission.intern_id == intern_id,
                AssignmentSubmission.deleted_at.is_(None),
            )
            .order_by(desc(AssignmentSubmission.attempt_number))
            .limit(1)
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_draft(
        self, db: AsyncSession, assignment_id: UUID, intern_id: UUID
    ) -> Optional[AssignmentSubmission]:
        """Returns existing Draft submission if any."""
        stmt = select(AssignmentSubmission).where(
            AssignmentSubmission.assignment_id == assignment_id,
            AssignmentSubmission.intern_id == intern_id,
            AssignmentSubmission.status == "Draft",
            AssignmentSubmission.deleted_at.is_(None),
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_approved_count(
        self, db: AsyncSession, assignment_id: UUID, intern_id: UUID
    ) -> int:
        stmt = select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == assignment_id,
            AssignmentSubmission.intern_id == intern_id,
            AssignmentSubmission.status == "Approved",
            AssignmentSubmission.deleted_at.is_(None),
        )
        res = await db.execute(stmt)
        return res.scalar() or 0

    async def count_by_status(
        self, db: AsyncSession, *, intern_id: Optional[UUID] = None
    ) -> dict:
        """Returns {status: count} dict for dashboard stats."""
        stmt = select(AssignmentSubmission.status, func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.deleted_at.is_(None)
        )
        if intern_id:
            stmt = stmt.where(AssignmentSubmission.intern_id == intern_id)
        stmt = stmt.group_by(AssignmentSubmission.status)
        res = await db.execute(stmt)
        return {row[0]: row[1] for row in res.fetchall()}


# ─────────────────────────────────────────────
# Comment Repository
# ─────────────────────────────────────────────

class SubmissionCommentRepository(
    BaseRepository[SubmissionComment, SubmissionCommentCreate, SubmissionCommentCreate]
):
    async def get_thread(
        self, db: AsyncSession, submission_id: UUID
    ) -> List[SubmissionComment]:
        """Return top-level comments (parent_id IS NULL) with replies eager-loaded."""
        stmt = (
            select(SubmissionComment)
            .options(
                selectinload(SubmissionComment.author),
                selectinload(SubmissionComment.replies).selectinload(SubmissionComment.author),
            )
            .where(
                SubmissionComment.submission_id == submission_id,
                SubmissionComment.parent_id.is_(None),
                SubmissionComment.deleted_at.is_(None),
            )
            .order_by(asc(SubmissionComment.created_at))
        )
        res = await db.execute(stmt)
        return list(res.scalars().all())


module_assignment_repo = ModuleAssignmentRepository(ModuleAssignment)
assignment_submission_repo = AssignmentSubmissionRepository(AssignmentSubmission)
submission_comment_repo = SubmissionCommentRepository(SubmissionComment)
