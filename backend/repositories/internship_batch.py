from typing import Optional, List, Tuple
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from sqlalchemy.orm import selectinload
from uuid import UUID
from models.internship_batch import InternshipBatch
from schemas.internship_batch import InternshipBatchCreate, InternshipBatchUpdate
from repositories.base import BaseRepository

class InternshipBatchRepository(BaseRepository[InternshipBatch, InternshipBatchCreate, InternshipBatchUpdate]):
    async def get_by_code(self, db: AsyncSession, batch_code: str) -> Optional[InternshipBatch]:
        stmt = (
            select(InternshipBatch)
            .where(InternshipBatch.batch_code == batch_code)
            .where(InternshipBatch.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def get_with_details(self, db: AsyncSession, id: UUID) -> Optional[InternshipBatch]:
        stmt = (
            select(InternshipBatch)
            .options(
                selectinload(InternshipBatch.program),
                selectinload(InternshipBatch.primary_mentor),
                selectinload(InternshipBatch.secondary_mentor)
            )
            .where(InternshipBatch.id == id)
            .where(InternshipBatch.deleted_at.is_(None))
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none()

    async def list_batches_with_details(
        self,
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        filters: dict = {},
        mentor_id: Optional[UUID] = None,
        intern_id: Optional[UUID] = None
    ) -> Tuple[List[InternshipBatch], int]:
        stmt = select(InternshipBatch).where(InternshipBatch.deleted_at.is_(None))
        
        # Apply filters
        for field, val in filters.items():
            if hasattr(InternshipBatch, field) and val is not None:
                stmt = stmt.where(getattr(InternshipBatch, field) == val)
                
        if mentor_id:
            stmt = stmt.where(
                or_(
                    InternshipBatch.primary_mentor_id == mentor_id,
                    InternshipBatch.secondary_mentor_id == mentor_id
                )
            )
            
        if intern_id:
            from models.intern_enrollment import InternEnrollment
            stmt = stmt.join(InternshipBatch.enrollments).where(
                InternEnrollment.intern_id == intern_id,
                InternEnrollment.deleted_at.is_(None)
            )
            
        count_stmt = select(func.count(InternshipBatch.id)).select_from(stmt.subquery())
        total_res = await db.execute(count_stmt)
        total = total_res.scalar() or 0
        
        stmt = stmt.options(
            selectinload(InternshipBatch.program),
            selectinload(InternshipBatch.primary_mentor),
            selectinload(InternshipBatch.secondary_mentor)
        ).order_by(InternshipBatch.created_at.desc())
        
        offset = (page - 1) * limit
        stmt = stmt.offset(offset).limit(limit)
        
        res = await db.execute(stmt)
        return list(res.scalars().all()), total

batch_repo = InternshipBatchRepository(InternshipBatch)
