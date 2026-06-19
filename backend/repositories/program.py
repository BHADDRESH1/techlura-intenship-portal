from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from models.program import Program
from schemas.program import ProgramCreate, ProgramUpdate
from repositories.base import BaseRepository
from typing import List, Tuple, Dict, Any, Optional

class ProgramRepository(BaseRepository[Program, ProgramCreate, ProgramUpdate]):
    async def get_multi_programs(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "created_at",
        order: str = "desc",
        search: Optional[str] = None,
        category: Optional[str] = None,
        status: Optional[str] = None,
        allowed_statuses: Optional[List[str]] = None,
        include_deleted: bool = False
    ) -> Tuple[List[Program], int, int, int, int]:
        # Count statement and Select statement
        count_stmt = select(func.count(Program.id))
        select_stmt = select(Program).options(
            selectinload(Program.primary_mentor),
            selectinload(Program.secondary_mentor),
            selectinload(Program.modules)
        )
        
        # Apply soft delete
        if not include_deleted:
            count_stmt = count_stmt.where(Program.deleted_at.is_(None))
            select_stmt = select_stmt.where(Program.deleted_at.is_(None))
            
        # Apply category filter
        if category and category != "All":
            count_stmt = count_stmt.where(Program.category == category)
            select_stmt = select_stmt.where(Program.category == category)
            
        # Apply status filters
        if allowed_statuses is not None:
            count_stmt = count_stmt.where(Program.status.in_(allowed_statuses))
            select_stmt = select_stmt.where(Program.status.in_(allowed_statuses))
        elif status:
            if status == "active":
                active_statuses = ["Published", "Applications Open", "Ongoing"]
                count_stmt = count_stmt.where(Program.status.in_(active_statuses))
                select_stmt = select_stmt.where(Program.status.in_(active_statuses))
            elif status != "All":
                count_stmt = count_stmt.where(Program.status == status)
                select_stmt = select_stmt.where(Program.status == status)
                
        # Apply search
        if search:
            search_cond = or_(
                Program.title.ilike(f"%{search}%"),
                Program.description.ilike(f"%{search}%"),
                Program.category.ilike(f"%{search}%"),
                Program.code.ilike(f"%{search}%")
            )
            count_stmt = count_stmt.where(search_cond)
            select_stmt = select_stmt.where(search_cond)
            
        # Total count
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        
        total_pages = (total + limit - 1) // limit if total > 0 else 1
        
        # Sort
        if hasattr(Program, sort):
            column = getattr(Program, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(desc(Program.created_at))
            
        # Pagination
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)
        
        res = await db.execute(select_stmt)
        items = res.scalars().all()
        
        return list(items), total, page, total_pages, limit

program_repo = ProgramRepository(Program)
