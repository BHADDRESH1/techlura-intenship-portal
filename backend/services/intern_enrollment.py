import csv
import io
import json
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_
from typing import List, Tuple, Optional, Dict, Any
from uuid import UUID
from datetime import datetime

from repositories.internship_batch import batch_repo
from repositories.intern_enrollment import enrollment_repo
from repositories.user import user_repo
from models.internship_batch import InternshipBatch
from models.intern_enrollment import InternEnrollment
from models.user import User
from models.role import Role
from models.audit_log import AuditLog
from models.program_module import ProgramModule
from models.module_resource import ModuleResource
from models.resource_progress import ResourceProgress
from models.module_assignment import ModuleAssignment
from models.assignment_submission import AssignmentSubmission
from schemas.intern_enrollment import InternEnrollmentCreate, InternEnrollmentUpdate
from core.exceptions import NotFoundException, TechluraException
from core.security import get_password_hash

class InternEnrollmentService:
    @staticmethod
    async def log_audit(db: AsyncSession, action: str, details: str, user_id: Optional[UUID]):
        log = AuditLog(action=action, details=details, user_id=user_id)
        db.add(log)
        await db.flush()

    @staticmethod
    async def list_enrollments(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        filters: dict = {},
        current_user: User
    ) -> Tuple[List[InternEnrollment], int]:
        """List enrollments with RBAC enforcement"""
        role_name = current_user.role.name.lower() if current_user.role else "intern"
        
        mentor_id = None
        if role_name == "mentor":
            mentor_id = current_user.id
        elif role_name == "intern":
            filters["intern_id"] = current_user.id
        elif role_name not in ["super admin", "admin", "hr"]:
            filters["intern_id"] = current_user.id

        return await enrollment_repo.list_enrollments_with_details(
            db,
            page=page,
            limit=limit,
            filters=filters,
            mentor_id=mentor_id
        )

    @staticmethod
    async def get_enrollment(db: AsyncSession, id: UUID, current_user: User) -> InternEnrollment:
        """Fetch single enrollment details and check permissions"""
        enrollment = await enrollment_repo.get_with_details(db, id)
        if not enrollment:
            raise NotFoundException("Enrollment not found")
            
        role_name = current_user.role.name.lower() if current_user.role else "intern"
        if role_name == "mentor":
            # Check if this mentor manages the batch
            batch = enrollment.batch
            if batch.primary_mentor_id != current_user.id and batch.secondary_mentor_id != current_user.id:
                raise TechluraException("Access denied: You are not assigned to this batch", status_code=403)
        elif role_name == "intern":
            if enrollment.intern_id != current_user.id:
                raise TechluraException("Access denied: You cannot view this enrollment", status_code=403)
                
        return enrollment

    @staticmethod
    async def enroll_intern_single(
        db: AsyncSession, *, batch_id: UUID, intern_id: UUID, current_user: User, override_capacity: bool = False
    ) -> InternEnrollment:
        """Enroll single intern into a batch with capacity validation"""
        batch = await batch_repo.get(db, batch_id)
        if not batch:
            raise NotFoundException("Batch not found")

        # 1. Prevent duplicate enrollments
        existing = await enrollment_repo.get_by_batch_and_intern(db, batch_id, intern_id)
        if existing:
            raise TechluraException("Intern is already enrolled in this batch")

        # 2. Check batch capacity constraints
        is_super_admin = (
            current_user.is_superuser or
            (current_user.role and current_user.role.name.lower() == "super admin")
        )
        if batch.current_strength >= batch.max_interns:
            if not (is_super_admin and override_capacity):
                raise TechluraException("Batch has reached maximum capacity")

        # 3. Fetch intern user details
        intern_user = await user_repo.get(db, intern_id)
        if not intern_user:
            raise NotFoundException("Intern user not found")

        # Load first program module if exists to set current module ID
        stmt = (
            select(ProgramModule)
            .where(ProgramModule.program_id == batch.program_id)
            .where(ProgramModule.deleted_at.is_(None))
            .order_by(ProgramModule.module_order.asc())
        )
        res = await db.execute(stmt)
        first_module = res.scalars().first()
        first_module_id = first_module.id if first_module else None

        enrollment = InternEnrollment(
            batch_id=batch_id,
            intern_id=intern_id,
            enrollment_status="Active",
            joined_at=datetime.utcnow(),
            current_module_id=first_module_id,
            completed_modules="[]",
            completed_activities="[]",
            progress_percentage=0.0,
            certificate_eligibility=False,
            mentor_id=batch.primary_mentor_id
        )
        db.add(enrollment)
        
        # Update batch strength
        batch.current_strength += 1
        db.add(batch)
        await db.flush()

        await InternEnrollmentService.log_audit(
            db,
            action="Intern Enrolled",
            details=f"Enrolled intern '{intern_user.full_name or intern_user.email}' in batch '{batch.batch_name}'",
            user_id=current_user.id
        )
        
        # Trigger initial progress calculation
        await InternEnrollmentService.update_progress(db, enrollment_id=enrollment.id)
        
        return await enrollment_repo.get_with_details(db, enrollment.id)

    @staticmethod
    async def enroll_interns_bulk(
        db: AsyncSession, *, batch_id: UUID, intern_ids: List[UUID], current_user: User
    ) -> List[InternEnrollment]:
        """Bulk enroll list of existing interns into a batch"""
        enrollments = []
        for intern_id in intern_ids:
            try:
                enrollment = await InternEnrollmentService.enroll_intern_single(
                    db,
                    batch_id=batch_id,
                    intern_id=intern_id,
                    current_user=current_user
                )
                enrollments.append(enrollment)
            except Exception as e:
                # Rollback current iteration, but we want it all transactional
                raise TechluraException(f"Failed bulk enrollment at intern {intern_id}: {str(e)}")
        return enrollments

    @staticmethod
    async def transfer_intern(
        db: AsyncSession, *, enrollment_id: UUID, new_batch_id: UUID, current_user: User
    ) -> InternEnrollment:
        """Transfer intern from one batch to another"""
        enrollment = await enrollment_repo.get(db, enrollment_id)
        if not enrollment:
            raise NotFoundException("Enrollment not found")

        if enrollment.batch_id == new_batch_id:
            raise TechluraException("Intern is already enrolled in this target batch")

        # Load old and new batch
        old_batch = await batch_repo.get(db, enrollment.batch_id)
        new_batch = await batch_repo.get(db, new_batch_id)
        
        if not new_batch:
            raise NotFoundException("Target batch not found")

        # Check new batch capacity
        is_super_admin = (
            current_user.is_superuser or
            (current_user.role and current_user.role.name.lower() == "super admin")
        )
        if new_batch.current_strength >= new_batch.max_interns:
            if not is_super_admin:
                raise TechluraException("Target batch has reached maximum capacity")

        # Update strengths
        if old_batch:
            old_batch.current_strength = max(0, old_batch.current_strength - 1)
            db.add(old_batch)

        new_batch.current_strength += 1
        db.add(new_batch)

        # Update enrollment batch
        enrollment.batch_id = new_batch_id
        # Update mentor to target batch's primary mentor
        enrollment.mentor_id = new_batch.primary_mentor_id
        db.add(enrollment)
        
        await db.flush()

        intern_user = await user_repo.get(db, enrollment.intern_id)
        await InternEnrollmentService.log_audit(
            db,
            action="Intern Transferred",
            details=f"Transferred intern '{intern_user.email}' from batch '{old_batch.batch_name if old_batch else 'None'}' to '{new_batch.batch_name}'",
            user_id=current_user.id
        )

        return await enrollment_repo.get_with_details(db, enrollment.id)

    @staticmethod
    async def update_enrollment(
        db: AsyncSession, *, id: UUID, update_in: InternEnrollmentUpdate, current_user: User
    ) -> InternEnrollment:
        """Update enrollment properties (e.g. drop/suspend intern)"""
        enrollment = await enrollment_repo.get(db, id)
        if not enrollment:
            raise NotFoundException("Enrollment not found")

        old_status = enrollment.enrollment_status
        new_status = update_in.enrollment_status

        # If status changes to dropped/suspended, we might want to decrement batch strength,
        # but let's check: "current_strength" tracks enrolled strength, usually we keep it or update.
        # Let's decrement current_strength if the status changes from Active to Dropped or Suspended.
        if new_status and new_status != old_status:
            batch = await batch_repo.get(db, enrollment.batch_id)
            if batch:
                if old_status in ["Active", "Invited"] and new_status in ["Dropped", "Suspended"]:
                    batch.current_strength = max(0, batch.current_strength - 1)
                    db.add(batch)
                elif old_status in ["Dropped", "Suspended"] and new_status in ["Active", "Invited"]:
                    # Re-enrolling checks capacity
                    is_super_admin = (
                        current_user.is_superuser or
                        (current_user.role and current_user.role.name.lower() == "super admin")
                    )
                    if batch.current_strength >= batch.max_interns and not is_super_admin:
                        raise TechluraException("Batch has reached maximum capacity")
                    batch.current_strength += 1
                    db.add(batch)

        # Map lists of UUIDs to JSON string columns
        update_dict = update_in.model_dump(exclude_unset=True)
        if "completed_modules" in update_dict and update_dict["completed_modules"] is not None:
            update_dict["completed_modules"] = json.dumps([str(mid) for mid in update_dict["completed_modules"]])
        if "completed_activities" in update_dict and update_dict["completed_activities"] is not None:
            update_dict["completed_activities"] = json.dumps([str(aid) for aid in update_dict["completed_activities"]])

        updated = await enrollment_repo.update(db, db_obj=enrollment, obj_in=update_dict, updated_by=current_user.email)
        await db.flush()

        await InternEnrollmentService.log_audit(
            db,
            action="Enrollment Updated",
            details=f"Updated enrollment ID {id} status to {updated.enrollment_status}",
            user_id=current_user.id
        )

        return await enrollment_repo.get_with_details(db, updated.id)

    @staticmethod
    async def remove_enrollment(db: AsyncSession, id: UUID, current_user: User) -> InternEnrollment:
        """Soft-delete/Remove enrollment record"""
        enrollment = await enrollment_repo.get(db, id)
        if not enrollment:
            raise NotFoundException("Enrollment not found")

        batch = await batch_repo.get(db, enrollment.batch_id)
        if batch and enrollment.enrollment_status in ["Active", "Invited"]:
            batch.current_strength = max(0, batch.current_strength - 1)
            db.add(batch)

        deleted = await enrollment_repo.remove(db, id=id, deleted_by=current_user.email, soft=True)
        await db.flush()

        await InternEnrollmentService.log_audit(
            db,
            action="Enrollment Removed",
            details=f"Removed enrollment for intern ID {enrollment.intern_id} from batch {enrollment.batch_id}",
            user_id=current_user.id
        )
        return deleted

    @staticmethod
    async def update_progress(db: AsyncSession, enrollment_id: UUID) -> InternEnrollment:
        """
        Recalculates the modules completed, activities completed, progress percentage, 
        and certificate eligibility, and updates the enrollment record.
        """
        enrollment = await enrollment_repo.get(db, enrollment_id)
        if not enrollment:
            raise NotFoundException("Enrollment not found")

        # Load batch to know the program
        batch = await batch_repo.get(db, enrollment.batch_id)
        if not batch:
            raise NotFoundException("Batch not found for enrollment")

        # 1. Load all published program modules
        stmt_mods = select(ProgramModule).where(
            ProgramModule.program_id == batch.program_id,
            ProgramModule.is_published == True,
            ProgramModule.deleted_at.is_(None)
        ).order_by(ProgramModule.module_order.asc())
        mods_res = await db.execute(stmt_mods)
        modules = mods_res.scalars().all()

        completed_modules_list = []
        completed_activities_list = []
        current_module_id = enrollment.current_module_id

        # Look for user's completed resources
        for module in modules:
            # Check completed resources in this module
            stmt_res = select(ModuleResource.id).where(
                ModuleResource.module_id == module.id,
                ModuleResource.deleted_at.is_(None)
            )
            res_res = await db.execute(stmt_res)
            resource_ids = list(res_res.scalars().all())
            
            resources_done = True
            if resource_ids:
                stmt_prog = select(func.count(ResourceProgress.id)).where(
                    ResourceProgress.user_id == enrollment.intern_id,
                    ResourceProgress.resource_id.in_(resource_ids),
                    ResourceProgress.status == "Completed",
                    ResourceProgress.deleted_at.is_(None)
                )
                res_prog = await db.execute(stmt_prog)
                completed_count = res_prog.scalar() or 0
                resources_done = (completed_count == len(resource_ids))

            # Check completed/approved activities (module_assignments) in this module
            stmt_act = select(ModuleAssignment.id, ModuleAssignment.is_mandatory).where(
                ModuleAssignment.module_id == module.id,
                ModuleAssignment.deleted_at.is_(None)
            )
            act_res = await db.execute(stmt_act)
            activities = act_res.all()
            
            activities_done = True
            for act_id, is_mandatory in activities:
                # Check if there is an approved submission
                stmt_sub = select(func.count(AssignmentSubmission.id)).where(
                    AssignmentSubmission.assignment_id == act_id,
                    AssignmentSubmission.intern_id == enrollment.intern_id,
                    AssignmentSubmission.status == "Approved",
                    AssignmentSubmission.deleted_at.is_(None)
                )
                sub_res = await db.execute(stmt_sub)
                sub_count = sub_res.scalar() or 0
                if sub_count > 0:
                    completed_activities_list.append(str(act_id))
                elif is_mandatory:
                    activities_done = False

            if resources_done and activities_done:
                completed_modules_list.append(str(module.id))

        # Determine the current module (the first incomplete published module in order)
        for module in modules:
            if str(module.id) not in completed_modules_list:
                current_module_id = module.id
                break
        else:
            # If all modules are complete, current_module_id remains the last one or None
            if modules:
                current_module_id = modules[-1].id

        # Calculate progress percentage:
        # We can calculate based on completed modules / total modules.
        # Or based on total approved activities & resources completed vs total available.
        # Let's use: (completed modules / total published modules) * 100
        # If total modules is 0, progress is 100%
        if modules:
            progress_pct = (len(completed_modules_list) / len(modules)) * 100.0
        else:
            progress_pct = 100.0

        # Certificate eligibility:
        # True if all published modules are completed.
        certificate_eligibility = (len(completed_modules_list) == len(modules)) and len(modules) > 0

        # Update enrollment record columns
        enrollment.completed_modules = json.dumps(completed_modules_list)
        enrollment.completed_activities = json.dumps(completed_activities_list)
        enrollment.current_module_id = current_module_id
        enrollment.progress_percentage = round(progress_pct, 2)
        enrollment.certificate_eligibility = certificate_eligibility

        if certificate_eligibility:
            enrollment.completed_at = datetime.utcnow()
            enrollment.enrollment_status = "Completed"
        
        db.add(enrollment)
        await db.flush()

        return enrollment

    @staticmethod
    async def import_via_csv(
        db: AsyncSession, *, batch_id: UUID, file_content: bytes, mode: str, current_user: User
    ) -> Dict[str, Any]:
        """
        Parses CSV data and enrolls/creates users.
        Mode 1 (import_existing): Enroll existing users.
        Mode 2 (create_new): Create new user accounts and enroll.
        """
        # Load batch
        batch = await batch_repo.get(db, batch_id)
        if not batch:
            raise NotFoundException("Batch not found")

        # Parse CSV content
        text_stream = io.StringIO(file_content.decode("utf-8"))
        reader = csv.DictReader(text_stream)

        # Standardize fieldnames to lowercase
        if reader.fieldnames:
            reader.fieldnames = [name.strip().lower() for name in reader.fieldnames]

        total_imported = 0
        enrolled_count = 0
        failed_records = []

        # Find the intern role object
        role_stmt = select(Role).where(Role.name.ilike("intern"))
        role_res = await db.execute(role_stmt)
        intern_role = role_res.scalar_one_or_none()
        role_id = intern_role.id if intern_role else None

        import re
        email_regex = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"

        for idx, row in enumerate(reader):
            email = row.get("email", "").strip()
            full_name = row.get("full_name", row.get("name", "")).strip()
            phone = row.get("phone", "").strip() or None
            
            if not email:
                failed_records.append({"row": idx + 1, "reason": "Missing email column"})
                continue
                
            if not re.match(email_regex, email):
                failed_records.append({"row": idx + 1, "email": email, "reason": "Invalid email address format"})
                continue

            try:
                # Mode 1: Import Existing Users
                if mode == "import_existing":
                    user = await user_repo.get_by_email(db, email)
                    if not user:
                        failed_records.append({"row": idx + 1, "email": email, "reason": "User does not exist in local DB"})
                        continue
                    
                    # Enroll user
                    await InternEnrollmentService.enroll_intern_single(
                        db,
                        batch_id=batch_id,
                        intern_id=user.id,
                        current_user=current_user
                    )
                    enrolled_count += 1
                    total_imported += 1

                # Mode 2: Create New Users
                elif mode == "create_new":
                    # Check if user already exists
                    user = await user_repo.get_by_email(db, email)
                    if not user:
                        # Auto-create user
                        hashed_pw = get_password_hash("Techlura@123")  # default temporary password
                        import uuid
                        user = User(
                            email=email,
                            hashed_password=hashed_pw,
                            full_name=full_name or email.split("@")[0],
                            phone=phone,
                            role_id=role_id,
                            supabase_id=f"local-mock-{uuid.uuid4()}",
                            first_login_password_change=True,
                            is_active=True,
                            status="active",
                            created_by=current_user.email,
                            updated_by=current_user.email
                        )
                        db.add(user)
                        await db.flush()
                        await db.refresh(user)
                        
                        await InternEnrollmentService.log_audit(
                            db,
                            action="CREATE_USER",
                            details=f"Created local user {email} (CSV import mode)",
                            user_id=current_user.id
                        )
                    
                    # Enroll the user in the batch
                    await InternEnrollmentService.enroll_intern_single(
                        db,
                        batch_id=batch_id,
                        intern_id=user.id,
                        current_user=current_user
                    )
                    enrolled_count += 1
                    total_imported += 1

                else:
                    raise TechluraException("Invalid import mode specified")

            except Exception as e:
                failed_records.append({"row": idx + 1, "email": email, "reason": str(e)})

        await db.flush()
        return {
            "total_imported": total_imported,
            "enrolled_count": enrolled_count,
            "failed_records": failed_records
        }
