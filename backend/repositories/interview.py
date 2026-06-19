from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from uuid import UUID

from models.interview import Interview
from schemas.interview import InterviewCreate, InterviewUpdate
from repositories.base import BaseRepository

class InterviewRepository(BaseRepository[Interview, InterviewCreate, InterviewUpdate]):
    async def get_with_relations(self, db: AsyncSession, id: UUID) -> Optional[Interview]:
        stmt = (
            select(Interview)
            .options(selectinload(Interview.application).selectinload(Interview.application.program))
            .options(selectinload(Interview.interviewer))
            .where(Interview.id == id)
            .where(Interview.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_with_relations(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "scheduled_at",
        order: str = "asc",
        filters: Dict[str, Any] = {},
        include_deleted: bool = False
    ) -> Tuple[List[Interview], int, int, int, int]:
        """Fetch interviews with relations loaded"""
        count_stmt = select(func.count(Interview.id))
        select_stmt = (
            select(Interview)
            .options(selectinload(Interview.application).selectinload(Interview.application.program))
            .options(selectinload(Interview.interviewer))
        )

        if not include_deleted:
            count_stmt = count_stmt.where(Interview.deleted_at.is_(None))
            select_stmt = select_stmt.where(Interview.deleted_at.is_(None))

        # Filter fields
        for field, value in filters.items():
            if hasattr(Interview, field) and value is not None:
                column = getattr(Interview, field)
                count_stmt = count_stmt.where(column == value)
                select_stmt = select_stmt.where(column == value)

        # Total count
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        # Sorting
        if hasattr(Interview, sort):
            column = getattr(Interview, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(asc(Interview.scheduled_at))

        # Offsets
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()

        return list(items), total, page, total_pages, limit

interview_repo = InterviewRepository(Interview)
