from typing import Optional, List, Tuple, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from uuid import UUID

from models.application import Application
from schemas.application import ApplicationCreate, ApplicationUpdate
from repositories.base import BaseRepository

from models.program import Program

class ApplicationRepository(BaseRepository[Application, ApplicationCreate, ApplicationUpdate]):
    async def get_with_program(self, db: AsyncSession, id: UUID) -> Optional[Application]:
        stmt = (
            select(Application)
            .options(
                selectinload(Application.program).selectinload(Program.modules),
                selectinload(Application.program).selectinload(Program.primary_mentor),
                selectinload(Application.program).selectinload(Program.secondary_mentor)
            )
            .where(Application.id == id)
            .where(Application.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_with_program(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "created_at",
        order: str = "desc",
        search: Optional[str] = None,
        search_fields: List[str] = [],
        filters: Dict[str, Any] = {},
        include_deleted: bool = False
    ) -> Tuple[List[Application], int, int, int, int]:
        """Fetch applications with program details joined"""
        # Base statements
        count_stmt = select(func.count(Application.id))
        select_stmt = select(Application).options(
            selectinload(Application.program).selectinload(Program.modules),
            selectinload(Application.program).selectinload(Program.primary_mentor),
            selectinload(Application.program).selectinload(Program.secondary_mentor)
        )

        if not include_deleted:
            count_stmt = count_stmt.where(Application.deleted_at.is_(None))
            select_stmt = select_stmt.where(Application.deleted_at.is_(None))

        # Apply exact filters
        for field, value in filters.items():
            if hasattr(Application, field) and value is not None:
                column = getattr(Application, field)
                count_stmt = count_stmt.where(column == value)
                select_stmt = select_stmt.where(column == value)

        # Apply search conditions
        if search and search_fields:
            conditions = []
            for field in search_fields:
                if hasattr(Application, field):
                    conditions.append(getattr(Application, field).ilike(f"%{search}%"))
            if conditions:
                count_stmt = count_stmt.where(or_(*conditions))
                select_stmt = select_stmt.where(or_(*conditions))

        # Get total
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        # Apply sorting
        if hasattr(Application, sort):
            column = getattr(Application, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(desc(Application.created_at))

        # Apply offset & limit
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()

        return list(items), total, page, total_pages, limit

application_repo = ApplicationRepository(Application)
