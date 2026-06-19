from typing import Optional, Tuple, List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from uuid import UUID
from models.user import User
from schemas.user import UserCreate, UserUpdate
from repositories.base import BaseRepository

class UserRepository(BaseRepository[User, UserCreate, UserUpdate]):
    async def get_by_email(self, db: AsyncSession, email: str) -> Optional[User]:
        stmt = select(User).options(selectinload(User.role)).where(User.email == email).where(User.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_by_supabase_id(self, db: AsyncSession, supabase_id: str) -> Optional[User]:
        stmt = select(User).options(selectinload(User.role)).where(User.supabase_id == supabase_id).where(User.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_with_role(self, db: AsyncSession, id: UUID) -> Optional[User]:
        stmt = select(User).options(selectinload(User.role)).where(User.id == id).where(User.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi_with_role(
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
    ) -> Tuple[List[User], int, int, int, int]:
        """Fetch users with roles loaded and filtered"""
        count_stmt = select(func.count(User.id))
        select_stmt = select(User).options(selectinload(User.role))

        if not include_deleted:
            count_stmt = count_stmt.where(User.deleted_at.is_(None))
            select_stmt = select_stmt.where(User.deleted_at.is_(None))

        # Direct filters (is_active, role_id, status)
        for field, value in filters.items():
            if hasattr(User, field) and value is not None:
                column = getattr(User, field)
                count_stmt = count_stmt.where(column == value)
                select_stmt = select_stmt.where(column == value)

        # Search across full_name, email, phone
        if search and search_fields:
            conditions = []
            for field in search_fields:
                if hasattr(User, field):
                    conditions.append(getattr(User, field).ilike(f"%{search}%"))
            if conditions:
                count_stmt = count_stmt.where(or_(*conditions))
                select_stmt = select_stmt.where(or_(*conditions))

        # Total count
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        # Sorting
        if hasattr(User, sort):
            column = getattr(User, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(desc(User.created_at))

        # Pagination offsets
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        res = await db.execute(select_stmt)
        items = res.scalars().all()

        return list(items), total, page, total_pages, limit

user_repo = UserRepository(User)

