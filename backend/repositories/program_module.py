from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from models.program_module import ProgramModule
from schemas.module import ProgramModuleCreate, ProgramModuleUpdate
from repositories.base import BaseRepository
from typing import List, Tuple, Dict, Any, Optional
from uuid import UUID

class ProgramModuleRepository(BaseRepository[ProgramModule, ProgramModuleCreate, ProgramModuleUpdate]):
    async def get_with_relations(self, db: AsyncSession, id: UUID, include_deleted: bool = False) -> Optional[ProgramModule]:
        """Fetch program module with resources and prerequisite loaded"""
        stmt = select(ProgramModule).options(
            selectinload(ProgramModule.resources),
            selectinload(ProgramModule.prerequisite)
        ).where(ProgramModule.id == id)
        if not include_deleted:
            stmt = stmt.where(ProgramModule.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_modules(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "module_order",
        order: str = "asc",
        search: Optional[str] = None,
        program_id: Optional[UUID] = None,
        is_published: Optional[bool] = None,
        include_deleted: bool = False
    ) -> Tuple[List[ProgramModule], int, int, int, int]:
        """Fetch paginated program modules supporting search, filter, and relations loading"""
        count_stmt = select(func.count(ProgramModule.id))
        select_stmt = select(ProgramModule).options(
            selectinload(ProgramModule.resources),
            selectinload(ProgramModule.prerequisite),
            selectinload(ProgramModule.program)
        )

        if not include_deleted:
            count_stmt = count_stmt.where(ProgramModule.deleted_at.is_(None))
            select_stmt = select_stmt.where(ProgramModule.deleted_at.is_(None))

        if program_id:
            count_stmt = count_stmt.where(ProgramModule.program_id == program_id)
            select_stmt = select_stmt.where(ProgramModule.program_id == program_id)

        if is_published is not None:
            count_stmt = count_stmt.where(ProgramModule.is_published == is_published)
            select_stmt = select_stmt.where(ProgramModule.is_published == is_published)

        if search:
            cond = or_(
                ProgramModule.module_title.ilike(f"%{search}%"),
                ProgramModule.module_description.ilike(f"%{search}%")
            )
            count_stmt = count_stmt.where(cond)
            select_stmt = select_stmt.where(cond)

        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        if hasattr(ProgramModule, sort):
            column = getattr(ProgramModule, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(asc(ProgramModule.module_order))

        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()
        return list(items), total, page, total_pages, limit

program_module_repo = ProgramModuleRepository(ProgramModule)
