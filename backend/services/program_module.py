from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from typing import List, Tuple, Dict, Any, Optional
from uuid import UUID
from datetime import datetime, timezone

from models.program_module import ProgramModule
from models.module_resource import ModuleResource
from models.resource_progress import ResourceProgress
from models.module_view import ModuleView
from models.resource_view import ResourceView
from models.module_assignment import ModuleAssignment
from models.assignment_submission import AssignmentSubmission
from models.application import Application
from models.user import User
from models.audit_log import AuditLog
from schemas.module import (
    ProgramModuleCreate, ProgramModuleUpdate,
    ModuleResourceCreate, ModuleResourceUpdate,
    ProgramModuleReorderItem
)
from repositories.program_module import program_module_repo
from repositories.module_resource import module_resource_repo
from repositories.program import program_repo
from core.exceptions import NotFoundException, ForbiddenException, TechluraException

class ProgramModuleService:

    @staticmethod
    async def log_audit(db: AsyncSession, action: str, details: str, user_id: Optional[UUID]):
        log = AuditLog(action=action, details=details, user_id=user_id)
        db.add(log)
        await db.flush()

    # ----------------- Module CRUD -----------------

    @staticmethod
    async def list_modules(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "module_order",
        order: str = "asc",
        search: Optional[str] = None,
        program_id: Optional[UUID] = None,
        is_published: Optional[bool] = None,
        current_user: Optional[User] = None
    ) -> Tuple[List[ProgramModule], int, int, int, int]:
        """List learning modules with filters and search"""
        # Determine if caller has admin privileges
        is_admin = False
        if current_user:
            role_name = current_user.role.name if current_user.role else None
            if current_user.is_superuser or role_name in ["admin", "super_admin", "hr", "mentor"]:
                is_admin = True

        # If user is an intern, enforce program enrollment and publication visibility
        if current_user and not is_admin:
            is_published = True
            # Enforce intern is enrolled in program if program_id filter is passed
            if program_id:
                enrolled = await ProgramModuleService.is_intern_enrolled(db, current_user.email, program_id)
                if not enrolled:
                    raise ForbiddenException("You are not enrolled in this internship program.")

        items, total, p, pages, l = await program_module_repo.get_multi_modules(
            db,
            page=page,
            limit=limit,
            sort=sort,
            order=order,
            search=search,
            program_id=program_id,
            is_published=is_published
        )

        # Compute dynamic unlock & completion flags if user is provided
        if current_user:
            for item in items:
                item.is_unlocked = await ProgramModuleService.is_module_unlocked(db, item, current_user)
                item.completion_status = await ProgramModuleService.get_module_completion_status(db, item.id, current_user.id)
                for res in item.resources:
                    res.user_progress = await ProgramModuleService.get_resource_progress_status(db, res.id, current_user.id)

        return items, total, p, pages, l

    @staticmethod
    async def get_module(db: AsyncSession, module_id: UUID, current_user: Optional[User] = None) -> ProgramModule:
        """Fetch module details, checks unlock permissions and logs view telemetry"""
        module = await program_module_repo.get_with_relations(db, module_id)
        if not module:
            raise NotFoundException("Learning module not found")

        if current_user:
            # Enforce enrollment check for interns
            is_admin = False
            role_name = current_user.role.name if current_user.role else None
            if current_user.is_superuser or role_name in ["admin", "super_admin", "hr", "mentor"]:
                is_admin = True

            if not is_admin:
                enrolled = await ProgramModuleService.is_intern_enrolled(db, current_user.email, module.program_id)
                if not enrolled:
                    raise ForbiddenException("You are not enrolled in this internship program.")
                if not module.is_published:
                    raise ForbiddenException("This learning module is not published.")
                
                # Verify sequential/date unlocking
                unlocked = await ProgramModuleService.is_module_unlocked(db, module, current_user)
                if not unlocked:
                    raise ForbiddenException("This learning module is currently locked.")

            # Log view telemetry
            await ProgramModuleService.log_module_view(db, module_id, current_user.id)
            module.is_unlocked = await ProgramModuleService.is_module_unlocked(db, module, current_user)
            module.completion_status = await ProgramModuleService.get_module_completion_status(db, module.id, current_user.id)
            for res in module.resources:
                res.user_progress = await ProgramModuleService.get_resource_progress_status(db, res.id, current_user.id)

        return module

    @staticmethod
    async def get_resource_progress_status(db: AsyncSession, resource_id: UUID, user_id: UUID) -> str:
        stmt = select(ResourceProgress.status).where(
            ResourceProgress.user_id == user_id,
            ResourceProgress.resource_id == resource_id,
            ResourceProgress.deleted_at.is_(None)
        )
        res = await db.execute(stmt)
        return res.scalar_one_or_none() or "Not Started"

    @staticmethod
    async def create_module(db: AsyncSession, *, module_in: ProgramModuleCreate, current_user: User) -> ProgramModule:
        """Create a new learning module for a program"""
        # Validate program exists
        program = await program_repo.get(db, module_in.program_id)
        if not program:
            raise NotFoundException("Program not found")

        # Create module obj
        db_obj = ProgramModule(**module_in.model_dump())
        db_obj.created_by = current_user.email
        db_obj.updated_by = current_user.email

        db.add(db_obj)
        await db.flush()

        # Log audit trail
        await ProgramModuleService.log_audit(
            db,
            action="Module Created",
            details=f"Module '{db_obj.module_title}' created for program code {program.code}.",
            user_id=current_user.id
        )

        db_id = db_obj.id
        db.expire(db_obj)
        return await ProgramModuleService.get_module(db, db_id)

    @staticmethod
    async def update_module(db: AsyncSession, *, module_id: UUID, module_in: ProgramModuleUpdate, current_user: User) -> ProgramModule:
        """Update module metadata"""
        module = await program_module_repo.get(db, module_id)
        if not module:
            raise NotFoundException("Learning module not found")

        update_data = module_in.model_dump(exclude_unset=True)
        
        # Audit log publish toggles
        if "is_published" in update_data and update_data["is_published"] != module.is_published:
            action = "Module Published" if update_data["is_published"] else "Module Unpublished"
            await ProgramModuleService.log_audit(
                db,
                action=action,
                details=f"Module '{module.module_title}' publication state changed.",
                user_id=current_user.id
            )

        for field, value in update_data.items():
            if hasattr(module, field):
                setattr(module, field, value)

        module.updated_by = current_user.email
        db.add(module)
        await db.flush()

        # General audit logs
        if not ("is_published" in update_data and len(update_data) == 1):
            await ProgramModuleService.log_audit(
                db,
                action="Module Updated",
                details=f"Module '{module.module_title}' updated.",
                user_id=current_user.id
            )

        db_id = module.id
        db.expire(module)
        return await ProgramModuleService.get_module(db, db_id)

    @staticmethod
    async def delete_module(db: AsyncSession, *, module_id: UUID, current_user: User) -> ProgramModule:
        """Soft-delete learning module"""
        module = await program_module_repo.get_with_relations(db, module_id)
        if not module:
            raise NotFoundException("Learning module not found")

        await program_module_repo.remove(db, id=module_id, deleted_by=current_user.email, soft=True)

        await ProgramModuleService.log_audit(
            db,
            action="Module Deleted",
            details=f"Module '{module.module_title}' soft-deleted.",
            user_id=current_user.id
        )
        return module

    @staticmethod
    async def reorder_modules(db: AsyncSession, *, reorders: List[ProgramModuleReorderItem], current_user: User):
        """Reorder modules in bulk"""
        for item in reorders:
            module = await program_module_repo.get(db, item.id)
            if module:
                module.module_order = item.module_order
                module.updated_by = current_user.email
                db.add(module)
        await db.flush()

        await ProgramModuleService.log_audit(
            db,
            action="Module Reordered",
            details=f"Learning modules reordered.",
            user_id=current_user.id
        )

    # ----------------- Resource Management CRUD -----------------

    @staticmethod
    async def list_resources(db: AsyncSession, module_id: UUID) -> List[ModuleResource]:
        return await module_resource_repo.get_resources_for_module(db, module_id)

    @staticmethod
    async def add_resource(db: AsyncSession, *, module_id: UUID, resource_in: ModuleResourceCreate, current_user: User) -> ModuleResource:
        """Attach a learning resource (file or link) to a module"""
        module = await program_module_repo.get(db, module_id)
        if not module:
            raise NotFoundException("Learning module not found")

        db_obj = ModuleResource(
            module_id=module_id,
            **resource_in.model_dump()
        )
        db_obj.created_by = current_user.email
        db_obj.updated_by = current_user.email

        db.add(db_obj)
        await db.flush()

        await ProgramModuleService.log_audit(
            db,
            action="Resource Uploaded",
            details=f"Resource '{db_obj.resource_title}' added to module '{module.module_title}'.",
            user_id=current_user.id
        )
        return db_obj

    @staticmethod
    async def delete_resource(db: AsyncSession, *, resource_id: UUID, current_user: User) -> ModuleResource:
        """Soft-delete resource item"""
        res = await module_resource_repo.get(db, resource_id)
        if not res:
            raise NotFoundException("Resource attachment not found")

        await module_resource_repo.remove(db, id=resource_id, deleted_by=current_user.email, soft=True)

        await ProgramModuleService.log_audit(
            db,
            action="Resource Deleted",
            details=f"Resource '{res.resource_title}' removed.",
            user_id=current_user.id
        )
        return res

    # ----------------- Progress Tracking & Telemetry -----------------

    @staticmethod
    async def is_intern_enrolled(db: AsyncSession, email: str, program_id: UUID) -> bool:
        from models.internship_batch import InternshipBatch
        from models.intern_enrollment import InternEnrollment
        from models.user import User
        from models.application import Application
        
        user_stmt = select(User.id).where(User.email == email, User.deleted_at.is_(None))
        user_res = await db.execute(user_stmt)
        user_id = user_res.scalar_one_or_none()
        if not user_id:
            return False

        # 1. Check new enrollments table (primary source of truth)
        stmt = select(InternEnrollment).join(InternshipBatch).where(
            InternEnrollment.intern_id == user_id,
            InternshipBatch.program_id == program_id,
            InternEnrollment.enrollment_status.in_(["Active", "Completed"]),
            InternEnrollment.deleted_at.is_(None),
            InternshipBatch.deleted_at.is_(None)
        )
        res = await db.execute(stmt)
        if res.scalar_one_or_none() is not None:
            return True

        # 2. Check legacy applications table for backward compatibility
        app_stmt = select(Application.id).where(
            Application.email == email,
            Application.program_id == program_id,
            Application.status == "Joined",
            Application.deleted_at.is_(None)
        )
        app_res = await db.execute(app_stmt)
        return app_res.scalar_one_or_none() is not None


    @staticmethod
    async def update_resource_progress(
        db: AsyncSession, *, resource_id: UUID, status: str, current_user: User
    ) -> ResourceProgress:
        """Logs/updates user progress on a resource and triggers sequential unlock validations"""
        resource = await module_resource_repo.get(db, resource_id)
        if not resource:
            raise NotFoundException("Resource attachment not found")

        # Check existing record
        stmt = select(ResourceProgress).where(
            ResourceProgress.user_id == current_user.id,
            ResourceProgress.resource_id == resource_id,
            ResourceProgress.deleted_at.is_(None)
        )
        res = await db.execute(stmt)
        progress = res.scalar_one_or_none()

        now = datetime.now(timezone.utc)
        completed_at = now if status == "Completed" else None

        if not progress:
            progress = ResourceProgress(
                user_id=current_user.id,
                resource_id=resource_id,
                status=status,
                completed_at=completed_at,
                created_by=current_user.email,
                updated_by=current_user.email
            )
            db.add(progress)
        else:
            progress.status = status
            progress.completed_at = completed_at
            progress.updated_by = current_user.email
            db.add(progress)

        await db.flush()
        
        # Log view telemetry as a trigger if marked in-progress or completed
        await ProgramModuleService.log_resource_view(db, resource_id, current_user.id)
        
        # Recalculate enrollment progress
        from models.internship_batch import InternshipBatch
        from models.intern_enrollment import InternEnrollment
        from models.program_module import ProgramModule
        from services.intern_enrollment import InternEnrollmentService
        
        mod_stmt = select(ProgramModule.program_id).where(ProgramModule.id == resource.module_id)
        mod_res = await db.execute(mod_stmt)
        program_id = mod_res.scalar_one_or_none()
        if program_id:
            enroll_stmt = select(InternEnrollment.id).join(InternshipBatch).where(
                InternEnrollment.intern_id == current_user.id,
                InternshipBatch.program_id == program_id,
                InternEnrollment.deleted_at.is_(None),
                InternshipBatch.deleted_at.is_(None)
            )
            enroll_res = await db.execute(enroll_stmt)
            enrollment_id = enroll_res.scalar_one_or_none()
            if enrollment_id:
                await InternEnrollmentService.update_progress(db, enrollment_id=enrollment_id)
        
        return progress

    @staticmethod
    async def _all_mandatory_activities_approved(db: AsyncSession, module_id: UUID, user_id: UUID) -> bool:
        """
        Returns True when every mandatory Learning Activity in this module
        has at least one Approved submission by the given user.
        Returns True vacuously when no mandatory activities exist.
        """
        stmt_ids = select(ModuleAssignment.id).where(
            ModuleAssignment.module_id == module_id,
            ModuleAssignment.is_mandatory == True,
            ModuleAssignment.deleted_at.is_(None),
        )
        res_ids = await db.execute(stmt_ids)
        mandatory_ids = list(res_ids.scalars().all())

        if not mandatory_ids:
            return True

        for act_id in mandatory_ids:
            stmt_approved = select(func.count(AssignmentSubmission.id)).where(
                AssignmentSubmission.assignment_id == act_id,
                AssignmentSubmission.intern_id == user_id,
                AssignmentSubmission.status == "Approved",
                AssignmentSubmission.deleted_at.is_(None),
            )
            res_approved = await db.execute(stmt_approved)
            if (res_approved.scalar() or 0) == 0:
                return False
        return True

    @staticmethod
    async def check_module_completion(db: AsyncSession, module_id: UUID, user_id: UUID) -> bool:
        """
        Extensible engine.
        A module is Completed when:
          1. All resources are marked Completed by the user, AND
          2. All mandatory Learning Activities have an Approved submission.
        If neither resources nor mandatory activities exist, returns True.
        """
        stmt_res = select(ModuleResource.id).where(
            ModuleResource.module_id == module_id,
            ModuleResource.deleted_at.is_(None)
        )
        res_res = await db.execute(stmt_res)
        resource_ids = list(res_res.scalars().all())

        resources_done = True
        if resource_ids:
            stmt_prog = select(func.count(ResourceProgress.id)).where(
                ResourceProgress.user_id == user_id,
                ResourceProgress.resource_id.in_(resource_ids),
                ResourceProgress.status == "Completed",
                ResourceProgress.deleted_at.is_(None)
            )
            res_prog = await db.execute(stmt_prog)
            completed_count = res_prog.scalar() or 0
            resources_done = completed_count == len(resource_ids)

        activities_done = await ProgramModuleService._all_mandatory_activities_approved(
            db, module_id, user_id
        )

        return resources_done and activities_done

    @staticmethod
    async def get_module_completion_status(db: AsyncSession, module_id: UUID, user_id: UUID) -> str:
        """Computes current module progress string (Not Started, In Progress, Completed)"""
        stmt_res = select(ModuleResource.id).where(
            ModuleResource.module_id == module_id,
            ModuleResource.deleted_at.is_(None)
        )
        res_res = await db.execute(stmt_res)
        resource_ids = list(res_res.scalars().all())

        # Check resource progress
        if resource_ids:
            stmt_prog = select(ResourceProgress.status).where(
                ResourceProgress.user_id == user_id,
                ResourceProgress.resource_id.in_(resource_ids),
                ResourceProgress.deleted_at.is_(None)
            )
            res_prog = await db.execute(stmt_prog)
            statuses = list(res_prog.scalars().all())
            if not statuses:
                return "Not Started"
            if len(statuses) < len(resource_ids) or not all(s == "Completed" for s in statuses):
                return "In Progress"

        # All resources done — now check mandatory activities
        activities_done = await ProgramModuleService._all_mandatory_activities_approved(
            db, module_id, user_id
        )
        if not activities_done:
            return "In Progress"

        return "Completed"

    @staticmethod
    async def is_module_unlocked(db: AsyncSession, module: ProgramModule, user: User) -> bool:
        """Determines module lock state checking dates, manual overrides, and sequential constraints"""
        role_name = user.role.name if user.role else None
        if user.is_superuser or role_name in ["admin", "super_admin", "hr", "mentor"]:
            return True

        # Check visibility settings
        if not module.is_published:
            return False

        if module.unlock_type == "immediate":
            return True

        if module.unlock_type == "manual":
            return module.is_manually_unlocked

        if module.unlock_type == "date_based":
            if not module.unlock_date:
                return True
            now = datetime.now(timezone.utc)
            ud = module.unlock_date.replace(tzinfo=timezone.utc) if module.unlock_date.tzinfo is None else module.unlock_date
            return now >= ud

        if module.unlock_type == "sequential":
            from models.internship_batch import InternshipBatch
            from models.intern_enrollment import InternEnrollment
            import json
            
            enroll_stmt = select(InternEnrollment).join(InternshipBatch).where(
                InternEnrollment.intern_id == user.id,
                InternshipBatch.program_id == module.program_id,
                InternEnrollment.deleted_at.is_(None),
                InternshipBatch.deleted_at.is_(None)
            ).limit(1)
            enroll_res = await db.execute(enroll_stmt)
            enrollment = enroll_res.scalar_one_or_none()
            if not enrollment:
                # Fallback to checking if enrolled via legacy Application table
                is_enrolled = await ProgramModuleService.is_intern_enrolled(db, user.email, module.program_id)
                if not is_enrolled:
                    return False
                
                # If enrolled via legacy table, evaluate completion dynamically
                if module.prerequisite_module_id:
                    return await ProgramModuleService.check_module_completion(db, module.prerequisite_module_id, user.id)
                
                stmt = select(ProgramModule).where(
                    ProgramModule.program_id == module.program_id,
                    ProgramModule.module_order < module.module_order,
                    ProgramModule.is_published.is_(True),
                    ProgramModule.deleted_at.is_(None)
                ).order_by(desc(ProgramModule.module_order)).limit(1)
                
                res = await db.execute(stmt)
                prev_module = res.scalar_one_or_none()
                if not prev_module:
                    return True  # First module in sequence is unlocked
                return await ProgramModuleService.check_module_completion(db, prev_module.id, user.id)
                
            try:
                completed_list = json.loads(enrollment.completed_modules)
            except Exception:
                completed_list = []

            # If prerequisite is set
            if module.prerequisite_module_id:
                return str(module.prerequisite_module_id) in completed_list

            # Otherwise find the module immediately preceding it by module_order
            stmt = select(ProgramModule).where(
                ProgramModule.program_id == module.program_id,
                ProgramModule.module_order < module.module_order,
                ProgramModule.is_published.is_(True),
                ProgramModule.deleted_at.is_(None)
            ).order_by(desc(ProgramModule.module_order)).limit(1)
            
            res = await db.execute(stmt)
            prev_module = res.scalar_one_or_none()
            if not prev_module:
                return True # First module in sequence is unlocked
            return str(prev_module.id) in completed_list

        return True

    @staticmethod
    async def log_module_view(db: AsyncSession, module_id: UUID, user_id: Optional[UUID]):
        view = ModuleView(module_id=module_id, user_id=user_id)
        db.add(view)
        await db.flush()

    @staticmethod
    async def log_resource_view(db: AsyncSession, resource_id: UUID, user_id: Optional[UUID]):
        view = ResourceView(resource_id=resource_id, user_id=user_id)
        db.add(view)
        await db.flush()

    # ----------------- Analytics -----------------

    @staticmethod
    async def get_module_analytics(db: AsyncSession, module_id: UUID) -> Dict[str, Any]:
        """Compiles analytics summary for a learning module"""
        module = await program_module_repo.get_with_relations(db, module_id)
        if not module:
            raise NotFoundException("Learning module not found")

        # 1. Total Views
        stmt_views = select(func.count(ModuleView.id)).where(ModuleView.module_id == module_id)
        res_views = await db.execute(stmt_views)
        total_views = res_views.scalar() or 0

        # 2. Enrolled interns count
        stmt_enrolled = select(func.count(Application.id)).where(
            Application.program_id == module.program_id,
            Application.status == "Joined",
            Application.deleted_at.is_(None)
        )
        res_enrolled = await db.execute(stmt_enrolled)
        enrolled_count = res_enrolled.scalar() or 0

        # 3. Completion rate %
        # Find all user records enrolled in this program
        stmt_users = select(User.id).join(
            Application, Application.email == User.email
        ).where(
            Application.program_id == module.program_id,
            Application.status == "Joined",
            Application.deleted_at.is_(None)
        )
        res_users = await db.execute(stmt_users)
        enrolled_user_ids = res_users.scalars().all()

        completed_count = 0
        completion_durations = []

        for uid in enrolled_user_ids:
            completed = await ProgramModuleService.check_module_completion(db, module_id, uid)
            if completed:
                completed_count += 1
                
                # Compute completion time for this user
                # Start view time
                stmt_start = select(func.min(ModuleView.viewed_at)).where(
                    ModuleView.module_id == module_id,
                    ModuleView.user_id == uid
                )
                res_start = await db.execute(stmt_start)
                start_time = res_start.scalar()

                # End completion time (max completed_at of progress)
                stmt_end = select(func.max(ResourceProgress.completed_at)).where(
                    ResourceProgress.resource_id.in_([r.id for r in module.resources]) if module.resources else False,
                    ResourceProgress.user_id == uid,
                    ResourceProgress.status == "Completed",
                    ResourceProgress.deleted_at.is_(None)
                )
                res_end = await db.execute(stmt_end)
                end_time = res_end.scalar()

                if start_time and end_time:
                    duration_hours = (end_time - start_time).total_seconds() / 3600.0
                    completion_durations.append(duration_hours)

        completion_pct = (completed_count / enrolled_count * 100) if enrolled_count > 0 else 0.0
        avg_duration = sum(completion_durations) / len(completion_durations) if completion_durations else 0.0

        # 4. Most viewed resource
        most_viewed_title = None
        if module.resources:
            r_ids = [r.id for r in module.resources]
            stmt_top = select(
                ResourceView.resource_id, func.count(ResourceView.id)
            ).where(
                ResourceView.resource_id.in_(r_ids)
            ).group_by(
                ResourceView.resource_id
            ).order_by(
                desc(func.count(ResourceView.id))
            ).limit(1)
            res_top = await db.execute(stmt_top)
            top_row = res_top.first()
            if top_row:
                top_resource = next((r for r in module.resources if r.id == top_row[0]), None)
                if top_resource:
                    most_viewed_title = top_resource.resource_title

        return {
            "views": total_views,
            "completion_pct": round(completion_pct, 2),
            "avg_completion_time_hours": round(avg_duration, 2),
            "most_viewed_resource": most_viewed_title
        }
