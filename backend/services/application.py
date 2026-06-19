from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Tuple, Dict, Any, Optional
from uuid import UUID
from sqlalchemy import select, func

from repositories.application import application_repo
from repositories.program import program_repo
from models.application import Application
from models.program import Program
from schemas.application import ApplicationCreate, ApplicationUpdate, DashboardStats
from core.exceptions import NotFoundException, TechluraException

class ApplicationService:
    @staticmethod
    async def list_applications(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "created_at",
        order: str = "desc",
        search: Optional[str] = None,
        status: Optional[str] = None,
        program_id: Optional[UUID] = None
    ) -> Tuple[List[Application], int, int, int, int]:
        """List candidate applications with filters and search"""
        filters = {}
        if status and status != "All":
            filters["status"] = status
        if program_id:
            filters["program_id"] = program_id
            
        search_fields = ["full_name", "email", "college", "branch"]
        
        return await application_repo.get_multi_with_program(
            db,
            page=page,
            limit=limit,
            sort=sort,
            order=order,
            search=search,
            search_fields=search_fields,
            filters=filters
        )

    @staticmethod
    async def get_application(db: AsyncSession, application_id: UUID) -> Application:
        """Get application details with program loaded"""
        application = await application_repo.get_with_program(db, application_id)
        if not application:
            raise NotFoundException("Application not found")
        return application

    @staticmethod
    async def submit_application(db: AsyncSession, *, app_in: ApplicationCreate) -> Application:
        """Submit a new internship application after performing business validations"""
        # Validate program track exists
        program = await program_repo.get(db, app_in.program_id)
        if not program:
            raise NotFoundException("Internship program not found")
            
        # Enforce that program status is exactly "Applications Open"
        if program.status != "Applications Open":
            raise TechluraException("This internship program is not currently accepting applications.")
            
        # Ensure current date is within opening_date and closing_date
        from datetime import datetime, timezone
        now = datetime.now(timezone.utc)
        
        def make_aware(dt):
            if dt and dt.tzinfo is None:
                return dt.replace(tzinfo=timezone.utc)
            return dt
            
        opening = make_aware(program.opening_date)
        closing = make_aware(program.closing_date)
        
        if opening and now < opening:
            raise TechluraException("Applications for this program have not opened yet.")
            
        if closing and now > closing:
            # Auto-close status if closing date has passed
            program.status = "Applications Closed"
            db.add(program)
            await db.flush()
            
            # Log auto-closing status
            from models.audit_log import AuditLog
            db.add(AuditLog(
                action="CLOSE_APPLICATIONS",
                details=f"Program {program.code} applications auto-closed (deadline passed).",
                user_id=None
            ))
            await db.flush()
            
            raise TechluraException("Applications for this program have closed.")
            
        # Check for duplicate submissions
        stmt = select(Application).where(
            Application.email == app_in.email,
            Application.program_id == app_in.program_id,
            Application.deleted_at.is_(None)
        )
        res = await db.execute(stmt)
        if res.scalar_one_or_none():
            raise TechluraException("You have already submitted an application for this track")
            
        # Total applications count (to enforce max_applications)
        stmt_count = select(func.count(Application.id)).where(
            Application.program_id == program.id,
            Application.deleted_at.is_(None)
        )
        res_count = await db.execute(stmt_count)
        current_apps_count = res_count.scalar() or 0
        
        if program.max_applications and current_apps_count >= program.max_applications:
            if not program.allow_waitlist:
                raise TechluraException("Applications limit reached for this program.")
                
        # Seats capacity checks based on "Selected" or "Joined" statuses
        stmt_filled = select(func.count(Application.id)).where(
            Application.program_id == program.id,
            Application.status.in_(["Selected", "Joined"]),
            Application.deleted_at.is_(None)
        )
        res_filled = await db.execute(stmt_filled)
        filled_seats = res_filled.scalar() or 0
        
        if filled_seats >= program.maximum_seats:
            if program.auto_close_seats:
                program.status = "Applications Closed"
                db.add(program)
                await db.flush()
                
                # Log audit close status
                from models.audit_log import AuditLog
                db.add(AuditLog(
                    action="CLOSE_APPLICATIONS",
                    details=f"Program {program.code} auto-closed as all {program.maximum_seats} seats are filled.",
                    user_id=None
                ))
                await db.flush()
                
                raise TechluraException("This program has filled all available seats.")
            else:
                if not program.allow_waitlist:
                    raise TechluraException("All seats for this program have been filled.")
                    
        # Create application record
        application = Application(**app_in.model_dump())
        db.add(application)
        await db.flush()
        
        # Load program details before returning
        return await application_repo.get_with_program(db, application.id)

    @staticmethod
    async def update_status(
        db: AsyncSession, *, application_id: UUID, new_status: str, current_user_email: str
    ) -> Application:
        """Update candidate application status"""
        application = await application_repo.get(db, application_id)
        if not application:
            raise NotFoundException("Application not found")
            
        old_status = application.status
        application.status = new_status
        await application_repo.update(db, db_obj=application, obj_in={}, updated_by=current_user_email)

        if new_status == "Joined" and old_status != "Joined":
            from models.user import User
            from models.role import Role
            from models.internship_batch import InternshipBatch
            from models.intern_enrollment import InternEnrollment
            from models.program_module import ProgramModule
            from core.security import get_password_hash
            from datetime import datetime
            import uuid
            
            cur_stmt = select(User).where(User.email == current_user_email, User.deleted_at.is_(None))
            cur_res = await db.execute(cur_stmt)
            current_user = cur_res.scalar_one_or_none()
            
            user_stmt = select(User).where(User.email == application.email, User.deleted_at.is_(None))
            user_res = await db.execute(user_stmt)
            user_obj = user_res.scalar_one_or_none()
            if not user_obj:
                role_stmt = select(Role).where(Role.name.ilike("intern"))
                role_res = await db.execute(role_stmt)
                intern_role = role_res.scalar_one_or_none()
                role_id = intern_role.id if intern_role else None
                
                hashed_pw = get_password_hash("Techlura@123")
                user_obj = User(
                    email=application.email,
                    hashed_password=hashed_pw,
                    full_name=application.full_name,
                    phone=application.phone,
                    role_id=role_id,
                    supabase_id=f"local-mock-{uuid.uuid4()}",
                    first_login_password_change=True,
                    is_active=True,
                    status="active",
                    created_by=current_user_email,
                    updated_by=current_user_email
                )
                db.add(user_obj)
                await db.flush()
                await db.refresh(user_obj)

            batch_stmt = select(InternshipBatch).where(
                InternshipBatch.program_id == application.program_id,
                InternshipBatch.batch_status == "Open",
                InternshipBatch.deleted_at.is_(None)
            ).order_by(InternshipBatch.created_at.asc()).limit(1)
            batch_res = await db.execute(batch_stmt)
            batch_obj = batch_res.scalar_one_or_none()
            if not batch_obj:
                batch_stmt = select(InternshipBatch).where(
                    InternshipBatch.program_id == application.program_id,
                    InternshipBatch.deleted_at.is_(None)
                ).order_by(InternshipBatch.created_at.asc()).limit(1)
                batch_res = await db.execute(batch_stmt)
                batch_obj = batch_res.scalar_one_or_none()
                
            if batch_obj:
                enroll_stmt = select(InternEnrollment).where(
                    InternEnrollment.batch_id == batch_obj.id,
                    InternEnrollment.intern_id == user_obj.id,
                    InternEnrollment.deleted_at.is_(None)
                )
                enroll_res = await db.execute(enroll_stmt)
                if not enroll_res.scalar_one_or_none():
                    mod_stmt = select(ProgramModule).where(
                        ProgramModule.program_id == application.program_id,
                        ProgramModule.deleted_at.is_(None)
                    ).order_by(ProgramModule.module_order.asc()).limit(1)
                    mod_res = await db.execute(mod_stmt)
                    first_mod = mod_res.scalar_one_or_none()
                    first_module_id = first_mod.id if first_mod else None
                    
                    enrollment = InternEnrollment(
                        batch_id=batch_obj.id,
                        intern_id=user_obj.id,
                        enrollment_status="Active",
                        joined_at=datetime.utcnow(),
                        current_module_id=first_module_id,
                        completed_modules="[]",
                        completed_activities="[]",
                        progress_percentage=0.0,
                        certificate_eligibility=False,
                        mentor_id=batch_obj.primary_mentor_id
                    )
                    db.add(enrollment)
                    batch_obj.current_strength += 1
                    db.add(batch_obj)
                    await db.flush()
                    
                    from models.audit_log import AuditLog
                    db.add(AuditLog(
                        action="Intern Enrolled",
                        details=f"Auto-enrolled candidate '{user_obj.email}' into batch '{batch_obj.batch_name}' via Application Joined status",
                        user_id=current_user.id if current_user else None
                    ))
                    await db.flush()

        return await application_repo.get_with_program(db, application.id)

    @staticmethod
    async def calculate_stats(db: AsyncSession) -> Dict[str, int]:
        """Calculates dynamic stats counts for the admin dashboard"""
        stmt_total = select(func.count(Application.id)).where(Application.deleted_at.is_(None))
        res_total = await db.execute(stmt_total)
        total = res_total.scalar() or 0

        stmt_review = select(func.count(Application.id)).where(Application.status == "Under Review").where(Application.deleted_at.is_(None))
        res_review = await db.execute(stmt_review)
        review = res_review.scalar() or 0

        stmt_selected = select(func.count(Application.id)).where(Application.status == "Selected").where(Application.deleted_at.is_(None))
        res_selected = await db.execute(stmt_selected)
        selected = res_selected.scalar() or 0

        stmt_rejected = select(func.count(Application.id)).where(Application.status == "Rejected").where(Application.deleted_at.is_(None))
        res_rejected = await db.execute(stmt_rejected)
        rejected = res_rejected.scalar() or 0

        stmt_programs = select(func.count(Program.id)).where(Program.status == "active").where(Program.deleted_at.is_(None))
        res_programs = await db.execute(stmt_programs)
        programs = res_programs.scalar() or 0

        return {
            "total_applications": total,
            "under_review_applications": review,
            "selected_applications": selected,
            "rejected_applications": rejected,
            "active_programs": programs
        }
