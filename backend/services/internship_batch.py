from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from typing import List, Tuple, Optional, Dict, Any
from uuid import UUID
from datetime import datetime

from repositories.internship_batch import batch_repo
from repositories.intern_enrollment import enrollment_repo
from models.internship_batch import InternshipBatch
from models.intern_enrollment import InternEnrollment
from models.program import Program
from models.user import User
from models.audit_log import AuditLog
from schemas.internship_batch import InternshipBatchCreate, InternshipBatchUpdate
from core.exceptions import NotFoundException, TechluraException

class InternshipBatchService:
    @staticmethod
    async def log_audit(db: AsyncSession, action: str, details: str, user_id: Optional[UUID]):
        log = AuditLog(action=action, details=details, user_id=user_id)
        db.add(log)
        await db.flush()

    @staticmethod
    async def list_batches(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        filters: dict = {},
        current_user: User
    ) -> Tuple[List[InternshipBatch], int]:
        """List batches with RBAC enforcement"""
        role_name = current_user.role.name.lower() if current_user.role else "intern"
        
        mentor_id = None
        intern_id = None
        
        if role_name == "mentor":
            mentor_id = current_user.id
        elif role_name == "intern":
            intern_id = current_user.id
        elif role_name not in ["super admin", "admin", "hr"]:
            # Fallback/default to intern restriction
            intern_id = current_user.id

        batches, total = await batch_repo.list_batches_with_details(
            db,
            page=page,
            limit=limit,
            filters=filters,
            mentor_id=mentor_id,
            intern_id=intern_id
        )
        return batches, total

    @staticmethod
    async def get_batch(db: AsyncSession, batch_id: UUID, current_user: User) -> InternshipBatch:
        """Fetch batch details and verify access"""
        batch = await batch_repo.get_with_details(db, batch_id)
        if not batch:
            raise NotFoundException("Batch not found")
            
        # Verify access
        role_name = current_user.role.name.lower() if current_user.role else "intern"
        if role_name == "mentor":
            if batch.primary_mentor_id != current_user.id and batch.secondary_mentor_id != current_user.id:
                raise TechluraException("Access denied: You are not assigned to this batch", status_code=403)
        elif role_name == "intern":
            # Check if intern is enrolled
            enrollment = await enrollment_repo.get_by_batch_and_intern(db, batch_id, current_user.id)
            if not enrollment:
                raise TechluraException("Access denied: You are not enrolled in this batch", status_code=403)
                
        return batch

    @staticmethod
    async def create_batch(
        db: AsyncSession, *, batch_in: InternshipBatchCreate, current_user: User
    ) -> InternshipBatch:
        """Create a new internship batch"""
        # Validate program exists
        program_stmt = select(Program).where(Program.id == batch_in.program_id, Program.deleted_at.is_(None))
        program_res = await db.execute(program_stmt)
        program = program_res.scalar_one_or_none()
        if not program:
            raise NotFoundException("Program not found")
            
        # Validate batch code uniqueness
        existing_batch = await batch_repo.get_by_code(db, batch_in.batch_code)
        if existing_batch:
            raise TechluraException(f"Batch code '{batch_in.batch_code}' is already in use")

        batch = await batch_repo.create(db, obj_in=batch_in, created_by=current_user.email)
        await db.flush()
        
        await InternshipBatchService.log_audit(
            db,
            action="Batch Created",
            details=f"Batch '{batch.batch_name}' ({batch.batch_code}) created for program '{program.title}'",
            user_id=current_user.id
        )
        return await batch_repo.get_with_details(db, batch.id)

    @staticmethod
    async def update_batch(
        db: AsyncSession, *, batch_id: UUID, batch_in: InternshipBatchUpdate, current_user: User
    ) -> InternshipBatch:
        """Update batch details with rules/constraints checking"""
        batch = await batch_repo.get(db, batch_id)
        if not batch:
            raise NotFoundException("Batch not found")

        # 1. Mentor Change Audit Log
        primary_changed = batch_in.primary_mentor_id is not None and batch_in.primary_mentor_id != batch.primary_mentor_id
        secondary_changed = batch_in.secondary_mentor_id is not None and batch_in.secondary_mentor_id != batch.secondary_mentor_id
        if primary_changed or secondary_changed:
            await InternshipBatchService.log_audit(
                db,
                action="Mentor Changed",
                details=f"Mentors updated for batch '{batch.batch_name}': primary={batch_in.primary_mentor_id}, secondary={batch_in.secondary_mentor_id}",
                user_id=current_user.id
            )

        # 2. Batch Completion Restriction check
        if batch_in.batch_status == "Completed" and batch.batch_status != "Completed":
            # Check all enrolled interns status
            stmt = select(InternEnrollment).where(
                InternEnrollment.batch_id == batch_id,
                InternEnrollment.deleted_at.is_(None)
            )
            res = await db.execute(stmt)
            enrollments = res.scalars().all()
            for enrollment in enrollments:
                if enrollment.enrollment_status not in ["Completed", "Dropped", "Suspended"]:
                    raise TechluraException(
                        "Cannot set batch status to Completed. All enrolled interns must be in Completed, Dropped, or Suspended status."
                    )

        # 3. Unique batch code check if modified
        if batch_in.batch_code and batch_in.batch_code != batch.batch_code:
            existing = await batch_repo.get_by_code(db, batch_in.batch_code)
            if existing:
                raise TechluraException(f"Batch code '{batch_in.batch_code}' is already in use")

        updated = await batch_repo.update(db, db_obj=batch, obj_in=batch_in, updated_by=current_user.email)
        await db.flush()
        
        await InternshipBatchService.log_audit(
            db,
            action="Batch Updated",
            details=f"Batch '{batch.batch_name}' updated",
            user_id=current_user.id
        )
        return await batch_repo.get_with_details(db, batch.id)

    @staticmethod
    async def delete_batch(db: AsyncSession, batch_id: UUID, current_user: User) -> InternshipBatch:
        """Soft-delete batch after checking active enrollments"""
        batch = await batch_repo.get(db, batch_id)
        if not batch:
            raise NotFoundException("Batch not found")

        # Check if there are active or invited enrollments
        stmt = select(func.count(InternEnrollment.id)).where(
            InternEnrollment.batch_id == batch_id,
            InternEnrollment.enrollment_status.in_(["Active", "Invited"]),
            InternEnrollment.deleted_at.is_(None)
        )
        res = await db.execute(stmt)
        count = res.scalar() or 0
        if count > 0:
            raise TechluraException("Cannot delete batch with active or invited enrolled interns")

        deleted = await batch_repo.remove(db, id=batch_id, deleted_by=current_user.email)
        await db.flush()
        
        await InternshipBatchService.log_audit(
            db,
            action="Batch Deleted",
            details=f"Batch '{batch.batch_name}' ({batch.batch_code}) deleted",
            user_id=current_user.id
        )
        return deleted

    @staticmethod
    async def get_dashboard_stats(db: AsyncSession) -> Dict[str, Any]:
        """Aggregate stats for batches and enrollments"""
        # Get count of batches by status
        batches_stmt = select(InternshipBatch.batch_status, func.count(InternshipBatch.id)).where(
            InternshipBatch.deleted_at.is_(None)
        ).group_by(InternshipBatch.batch_status)
        batches_res = await db.execute(batches_stmt)
        status_counts = dict(batches_res.all())
        
        total_batches = sum(status_counts.values())
        open_batches = status_counts.get("Open", 0)
        completed_batches = status_counts.get("Completed", 0)
        
        # Intern counts & progress
        enrollments_stmt = select(
            func.count(InternEnrollment.id),
            func.sum(
                select(func.count(InternEnrollment.id))
                .where(InternEnrollment.enrollment_status == "Completed", InternEnrollment.deleted_at.is_(None))
                .scalar_subquery()
            ),
            func.sum(
                select(func.count(InternEnrollment.id))
                .where(InternEnrollment.certificate_eligibility == True, InternEnrollment.deleted_at.is_(None))
                .scalar_subquery()
            ),
            func.avg(InternEnrollment.progress_percentage)
        ).where(
            InternEnrollment.deleted_at.is_(None),
            InternEnrollment.enrollment_status.in_(["Active", "Completed"])
        )
        
        # Wait, SQLite avg and count can be queried directly
        stats_stmt = select(
            func.count(InternEnrollment.id),
            func.avg(InternEnrollment.progress_percentage)
        ).where(
            InternEnrollment.deleted_at.is_(None)
        )
        stats_res = await db.execute(stats_stmt)
        total_interns, avg_progress = stats_res.first()
        
        # Total completed interns
        completed_stmt = select(func.count(InternEnrollment.id)).where(
            InternEnrollment.enrollment_status == "Completed",
            InternEnrollment.deleted_at.is_(None)
        )
        comp_res = await db.execute(completed_stmt)
        completed_interns = comp_res.scalar() or 0
        
        # Total certificate eligible
        eligible_stmt = select(func.count(InternEnrollment.id)).where(
            InternEnrollment.certificate_eligibility == True,
            InternEnrollment.deleted_at.is_(None)
        )
        elig_res = await db.execute(eligible_stmt)
        ready_for_certificate = elig_res.scalar() or 0
        
        return {
            "total_batches": total_batches,
            "open_batches": open_batches,
            "completed_batches": completed_batches,
            "total_interns": total_interns or 0,
            "completed_interns": completed_interns,
            "ready_for_certificate": ready_for_certificate,
            "average_progress": round(avg_progress or 0.0, 2)
        }
