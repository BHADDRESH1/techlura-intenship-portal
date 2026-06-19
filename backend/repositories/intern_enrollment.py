from typing import Optional, List, Tuple
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from uuid import UUID
from models.intern_enrollment import InternEnrollment
from models.internship_batch import InternshipBatch
from models.user import User
from schemas.intern_enrollment import InternEnrollmentCreate, InternEnrollmentUpdate
from repositories.base import BaseRepository

class InternEnrollmentRepository(BaseRepository[InternEnrollment, InternEnrollmentCreate, InternEnrollmentUpdate]):
    async def get_by_batch_and_intern(
        self, db: AsyncSession, batch_id: UUID, intern_id: UUID
    ) -> Optional[InternEnrollment]:
        stmt = (
            select(InternEnrollment)
            .where(InternEnrollment.batch_id == batch_id)
            .where(InternEnrollment.intern_id == intern_id)
            .where(InternEnrollment.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_with_details(self, db: AsyncSession, id: UUID) -> Optional[InternEnrollment]:
        stmt = (
            select(InternEnrollment)
            .options(
                selectinload(InternEnrollment.intern).selectinload(User.role),
                selectinload(InternEnrollment.mentor).selectinload(User.role),
                selectinload(InternEnrollment.batch).selectinload(InternshipBatch.program),
                selectinload(InternEnrollment.current_module)
            )
            .where(InternEnrollment.id == id)
            .where(InternEnrollment.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def list_enrollments_with_details(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        filters: dict = {},
        mentor_id: Optional[UUID] = None
    ) -> Tuple[List[InternEnrollment], int]:
        stmt = select(InternEnrollment).where(InternEnrollment.deleted_at.is_(None))
        
        # Apply filters
        for field, val in filters.items():
            if hasattr(InternEnrollment, field) and val is not None:
                stmt = stmt.where(getattr(InternEnrollment, field) == val)
                
        if mentor_id:
            stmt = stmt.where(InternEnrollment.mentor_id == mentor_id)
            
        count_stmt = select(func.count(InternEnrollment.id)).select_from(stmt.subquery())
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        
        stmt = stmt.options(
            selectinload(InternEnrollment.intern).selectinload(User.role),
            selectinload(InternEnrollment.mentor).selectinload(User.role),
            selectinload(InternEnrollment.batch).selectinload(InternshipBatch.program),
            selectinload(InternEnrollment.current_module)
        ).order_by(InternEnrollment.created_at.desc())
        
        offset = (page - 1) * limit
        stmt = stmt.offset(offset).limit(limit)
        
        res = await db.execute(stmt)
        return list(res.scalars().all()), total

enrollment_repo = InternEnrollmentRepository(InternEnrollment)
