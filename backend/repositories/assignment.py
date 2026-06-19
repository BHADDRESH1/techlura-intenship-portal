from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from uuid import UUID

from models.assignment import Assignment
from models.task import Task
from models.user import User
from models.program import Program
from schemas.assignment import AssignmentCreate, AssignmentGradeUpdate
from repositories.base import BaseRepository

class AssignmentRepository(BaseRepository[Assignment, AssignmentCreate, AssignmentGradeUpdate]):
    async def get_with_relations(self, db: AsyncSession, id: UUID) -> Optional[Assignment]:
        stmt = (
            select(Assignment)
            .options(
                selectinload(Assignment.task).selectinload(Task.program).selectinload(Program.modules),
                selectinload(Assignment.task).selectinload(Task.program).selectinload(Program.primary_mentor),
                selectinload(Assignment.task).selectinload(Task.program).selectinload(Program.secondary_mentor),
                selectinload(Assignment.user).selectinload(User.role)
            )
            .where(Assignment.id == id)
            .where(Assignment.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_with_relations(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "created_at",
        order: str = "desc",
        filters: Dict[str, Any] = {},
        include_deleted: bool = False
    ) -> Tuple[List[Assignment], int, int, int, int]:
        """Fetch submissions with related objects pre-loaded"""
        count_stmt = select(func.count(Assignment.id))
        select_stmt = (
            select(Assignment)
            .options(
                selectinload(Assignment.task).selectinload(Task.program).selectinload(Program.modules),
                selectinload(Assignment.task).selectinload(Task.program).selectinload(Program.primary_mentor),
                selectinload(Assignment.task).selectinload(Task.program).selectinload(Program.secondary_mentor),
                selectinload(Assignment.user).selectinload(User.role)
            )
        )

        if not include_deleted:
            count_stmt = count_stmt.where(Assignment.deleted_at.is_(None))
            select_stmt = select_stmt.where(Assignment.deleted_at.is_(None))

        # Filter fields
        for field, value in filters.items():
            if hasattr(Assignment, field) and value is not None:
                column = getattr(Assignment, field)
                count_stmt = count_stmt.where(column == value)
                select_stmt = select_stmt.where(column == value)

        # Total count
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        # Sorting
        if hasattr(Assignment, sort):
            column = getattr(Assignment, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(desc(Assignment.created_at))

        # Offsets
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()

        return list(items), total, page, total_pages, limit

assignment_repo = AssignmentRepository(Assignment)
