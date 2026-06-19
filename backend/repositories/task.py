from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from uuid import UUID

from models.task import Task
from schemas.task import TaskCreate, TaskUpdate
from repositories.base import BaseRepository

from models.program import Program

class TaskRepository(BaseRepository[Task, TaskCreate, TaskUpdate]):
    async def get_with_program(self, db: AsyncSession, id: UUID) -> Optional[Task]:
        stmt = (
            select(Task)
            .options(
                selectinload(Task.program).selectinload(Program.modules),
                selectinload(Task.program).selectinload(Program.primary_mentor),
                selectinload(Task.program).selectinload(Program.secondary_mentor)
            )
            .where(Task.id == id)
            .where(Task.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_with_program(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "due_date",
        order: str = "asc",
        search: Optional[str] = None,
        search_fields: List[str] = [],
        filters: Dict[str, Any] = {},
        include_deleted: bool = False
    ) -> Tuple[List[Task], int, int, int, int]:
        """Fetch tasks with program details loaded"""
        count_stmt = select(func.count(Task.id))
        select_stmt = select(Task).options(
            selectinload(Task.program).selectinload(Program.modules),
            selectinload(Task.program).selectinload(Program.primary_mentor),
            selectinload(Task.program).selectinload(Program.secondary_mentor)
        )

        if not include_deleted:
            count_stmt = count_stmt.where(Task.deleted_at.is_(None))
            select_stmt = select_stmt.where(Task.deleted_at.is_(None))

        # Apply direct filters
        for field, value in filters.items():
            if hasattr(Task, field) and value is not None:
                column = getattr(Task, field)
                count_stmt = count_stmt.where(column == value)
                select_stmt = select_stmt.where(column == value)

        # Apply search condition
        if search and search_fields:
            conditions = []
            for field in search_fields:
                if hasattr(Task, field):
                    conditions.append(getattr(Task, field).ilike(f"%{search}%"))
            if conditions:
                count_stmt = count_stmt.where(or_(*conditions))
                select_stmt = select_stmt.where(or_(*conditions))

        # Total count
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        # Sorting
        if hasattr(Task, sort):
            column = getattr(Task, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(asc(Task.due_date))

        # Offsets
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()

        return list(items), total, page, total_pages, limit

task_repo = TaskRepository(Task)
