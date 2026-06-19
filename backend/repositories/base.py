from typing import Any, Dict, Generic, List, Optional, Type, TypeVar, Union, Tuple
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.sql import func as sql_func
from uuid import UUID

from models.base import BaseUUIDModel

ModelType = TypeVar("ModelType", bound=BaseUUIDModel)
CreateSchemaType = TypeVar("CreateSchemaType", bound=BaseModel)
UpdateSchemaType = TypeVar("UpdateSchemaType", bound=BaseModel)

class BaseRepository(Generic[ModelType, CreateSchemaType, UpdateSchemaType]):
    def __init__(self, model: Type[ModelType]):
        self.model = model

    async def get(self, db: AsyncSession, id: UUID, include_deleted: bool = False) -> Optional[ModelType]:
        """Fetch a single record by UUID"""
        stmt = select(self.model).where(self.model.id == id)
        if not include_deleted:
            stmt = stmt.where(self.model.deleted_at.is_(None))
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_multi(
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
    ) -> Tuple[List[ModelType], int, int, int, int]:
        """
        Generic dynamic list query supporting pagination, sorting, search and direct filter parameters.
        Returns: (items, total_count, current_page, total_pages, page_limit)
        """
        # Base statements
        count_stmt = select(func.count(self.model.id))
        select_stmt = select(self.model)

        # Apply soft-delete filter
        if not include_deleted:
            count_stmt = count_stmt.where(self.model.deleted_at.is_(None))
            select_stmt = select_stmt.where(self.model.deleted_at.is_(None))

        # Apply exact matches filters
        for field, value in filters.items():
            if hasattr(self.model, field) and value is not None:
                column = getattr(self.model, field)
                count_stmt = count_stmt.where(column == value)
                select_stmt = select_stmt.where(column == value)

        # Apply text search across search fields
        if search and search_fields:
            search_conditions = []
            for field in search_fields:
                if hasattr(self.model, field):
                    column = getattr(self.model, field)
                    search_conditions.append(column.ilike(f"%{search}%"))
            if search_conditions:
                count_stmt = count_stmt.where(or_(*search_conditions))
                select_stmt = select_stmt.where(or_(*search_conditions))

        # Fetch total records count
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0

        # Calculate pages
        total_pages = (total + limit - 1) // limit if total > 0 else 1

        # Apply sorting
        if hasattr(self.model, sort):
            column = getattr(self.model, sort)
            order_fn = desc if order.lower() == "desc" else asc
            select_stmt = select_stmt.order_by(order_fn(column))
        else:
            select_stmt = select_stmt.order_by(desc(self.model.created_at))

        # Apply pagination offsets
        offset = (page - 1) * limit
        select_stmt = select_stmt.offset(offset).limit(limit)

        # Execute
        res = await db.execute(select_stmt)
        items = res.scalars().all()

        return list(items), total, page, total_pages, limit

    async def create(
        self, db: AsyncSession, *, obj_in: CreateSchemaType, created_by: Optional[str] = None
    ) -> ModelType:
        """Create new record"""
        obj_in_data = obj_in.model_dump()
        db_obj = self.model(**obj_in_data)
        if created_by:
            db_obj.created_by = created_by
            db_obj.updated_by = created_by
        db.add(db_obj)
        await db.flush()
        await db.refresh(db_obj)
        return db_obj

    async def update(
        self,
        db: AsyncSession,
        *,
        db_obj: ModelType,
        obj_in: Union[UpdateSchemaType, Dict[str, Any]],
        updated_by: Optional[str] = None
    ) -> ModelType:
        """Update existing record"""
        if isinstance(obj_in, dict):
            update_data = obj_in
        else:
            update_data = obj_in.model_dump(exclude_unset=True)

        for field, value in update_data.items():
            if hasattr(db_obj, field):
                setattr(db_obj, field, value)

        if updated_by:
            db_obj.updated_by = updated_by
            
        db.add(db_obj)
        await db.flush()
        await db.refresh(db_obj)
        return db_obj

    async def remove(
        self, db: AsyncSession, *, id: UUID, deleted_by: Optional[str] = None, soft: bool = True
    ) -> Optional[ModelType]:
        """Remove record (supports soft and hard deletes)"""
        db_obj = await self.get(db, id, include_deleted=True)
        if not db_obj:
            return None
            
        if soft:
            db_obj.deleted_at = sql_func.now()
            if deleted_by:
                db_obj.updated_by = deleted_by
            db.add(db_obj)
            await db.flush()
            await db.refresh(db_obj)
        else:
            await db.delete(db_obj)
            await db.flush()
            
        return db_obj

    async def restore(self, db: AsyncSession, *, id: UUID) -> Optional[ModelType]:
        """Restore soft-deleted record"""
        db_obj = await self.get(db, id, include_deleted=True)
        if db_obj and db_obj.deleted_at is not None:
            db_obj.deleted_at = None
            db.add(db_obj)
            await db.flush()
            await db.refresh(db_obj)
        return db_obj
