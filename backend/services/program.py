from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_, desc, asc
from sqlalchemy.orm import selectinload
from typing import List, Tuple, Dict, Any, Optional
from uuid import UUID
import re
from datetime import datetime, timezone

from repositories.program import program_repo
from models.program import Program
from models.program_module import ProgramModule
from models.module_resource import ModuleResource
from models.user import User
from models.audit_log import AuditLog
from schemas.program import ProgramCreate, ProgramUpdate
from core.exceptions import NotFoundException, ForbiddenException, TechluraException

class ProgramService:
    @staticmethod
    def _generate_category_prefix(category: str) -> str:
        if not category:
            return "PRG"
        cat = category.strip()
        cat_lower = cat.lower()
        if "web" in cat_lower:
            return "WEB"
        if "python" in cat_lower:
            return "PY"
        if "ai" in cat_lower or "artificial intelligence" in cat_lower:
            return "AI"
        if "data science" in cat_lower or "science" in cat_lower:
            return "DS"
        if "design" in cat_lower:
            return "DES"
        
        words = [w for w in cat.split() if w]
        if len(words) >= 2:
            prefix = "".join(w[0].upper() for w in words if w[0].isalpha())
        else:
            prefix = "".join(c.upper() for c in cat if c.isalpha())[:3]
        return prefix if prefix else "PRG"

    @staticmethod
    async def _generate_unique_code(db: AsyncSession, category: str) -> str:
        prefix = ProgramService._generate_category_prefix(category)
        year = datetime.now().year
        pattern = f"{prefix}-{year}-%"
        stmt = select(Program.code).where(Program.code.like(pattern))
        res = await db.execute(stmt)
        codes = res.scalars().all()
        
        max_serial = 0
        for code in codes:
            parts = code.split("-")
            if len(parts) == 3:
                try:
                    serial = int(parts[2])
                    if serial > max_serial:
                        max_serial = serial
                except ValueError:
                    pass
        next_serial = max_serial + 1
        return f"{prefix}-{year}-{next_serial:03d}"

    @staticmethod
    def _slugify(text: str) -> str:
        text = text.lower()
        text = re.sub(r'[^a-z0-9\s-]', '', text)
        text = re.sub(r'[\s-]+', '-', text).strip('-')
        return text

    @staticmethod
    async def _generate_unique_slug(db: AsyncSession, title: str) -> str:
        base_slug = ProgramService._slugify(title)
        if not base_slug:
            base_slug = "program"
        
        slug = base_slug
        counter = 1
        while True:
            stmt = select(Program).where(Program.slug == slug)
            res = await db.execute(stmt)
            if not res.scalar_one_or_none():
                break
            slug = f"{base_slug}-{counter}"
            counter += 1
        return slug

    @staticmethod
    async def log_audit(db: AsyncSession, action: str, details: str, user_id: Optional[UUID]):
        log = AuditLog(action=action, details=details, user_id=user_id)
        db.add(log)
        await db.flush()

    @staticmethod
    async def list_programs(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "created_at",
        order: str = "desc",
        search: Optional[str] = None,
        category: Optional[str] = None,
        status: Optional[str] = "active",
        allowed_statuses: Optional[List[str]] = None
    ) -> Tuple[List[Program], int, int, int, int]:
        """List internship programs with filters and search"""
        return await program_repo.get_multi_programs(
            db,
            page=page,
            limit=limit,
            sort=sort,
            order=order,
            search=search,
            category=category,
            status=status,
            allowed_statuses=allowed_statuses
        )

    @staticmethod
    async def get_program(db: AsyncSession, program_id: UUID) -> Program:
        """Get program by ID, eager loading relationships"""
        stmt = select(Program).options(
            selectinload(Program.primary_mentor),
            selectinload(Program.secondary_mentor),
            selectinload(Program.modules).selectinload(ProgramModule.resources)
        ).where(Program.id == program_id, Program.deleted_at.is_(None))
        res = await db.execute(stmt)
        program = res.scalar_one_or_none()
        if not program:
            raise NotFoundException("Program track not found")
        return program

    @staticmethod
    async def get_program_by_slug(db: AsyncSession, slug: str) -> Program:
        """Get program by slug, eager loading relationships"""
        stmt = select(Program).options(
            selectinload(Program.primary_mentor),
            selectinload(Program.secondary_mentor),
            selectinload(Program.modules).selectinload(ProgramModule.resources)
        ).where(Program.slug == slug, Program.deleted_at.is_(None))
        res = await db.execute(stmt)
        program = res.scalar_one_or_none()
        if not program:
            raise NotFoundException("Program track not found")
        return program

    @staticmethod
    async def create_program(
        db: AsyncSession, *, program_in: ProgramCreate, current_user: User
    ) -> Program:
        """Create a new program track"""
        code = await ProgramService._generate_unique_code(db, program_in.category)
        slug = await ProgramService._generate_unique_slug(db, program_in.title)
        
        modules_data = program_in.modules or []
        program_data = program_in.model_dump(exclude={"modules"})
        program_data["code"] = code
        program_data["slug"] = slug
        
        db_obj = Program(**program_data)
        db_obj.created_by = current_user.email
        db_obj.updated_by = current_user.email
        
        import uuid
        for i, item in enumerate(modules_data):
            mod_obj = ProgramModule(
                id=uuid.uuid4(),
                module_title=item.module_title,
                module_description=item.module_description,
                module_order=item.module_order if item.module_order is not None else i,
                estimated_duration=item.estimated_duration
            )
            db_obj.modules.append(mod_obj)
            
        db.add(db_obj)
        await db.flush()
        
        # Log audit
        await ProgramService.log_audit(
            db,
            action="CREATE_PROGRAM",
            details=f"Program '{db_obj.title}' (Code: {db_obj.code}) created.",
            user_id=current_user.id
        )
        
        # Log mentor assignment
        if db_obj.primary_mentor_id or db_obj.secondary_mentor_id:
            await ProgramService.log_audit(
                db,
                action="ASSIGN_MENTOR",
                details=f"Mentors assigned to program {db_obj.code}: Primary={db_obj.primary_mentor_id}, Secondary={db_obj.secondary_mentor_id}",
                user_id=current_user.id
            )
            
        db_id = db_obj.id
        db.expire(db_obj)
        return await ProgramService.get_program(db, db_id)

    @staticmethod
    async def update_program(
        db: AsyncSession, *, program_id: UUID, program_in: ProgramUpdate, current_user: User
    ) -> Program:
        """Update a program track"""
        program = await ProgramService.get_program(db, program_id)
        
        # Super Admin checks for Archived edits
        is_super_admin = current_user.is_superuser or (current_user.role and current_user.role.name == "super_admin")
        if program.status == "Archived" and not is_super_admin:
            raise ForbiddenException("Editing archived programs is restricted to Super Admins only.")
            
        update_data = program_in.model_dump(exclude_unset=True, exclude={"modules"})
        
        # Log mentor assignments if changed
        primary_changed = ("primary_mentor_id" in update_data) and (program.primary_mentor_id != update_data["primary_mentor_id"])
        secondary_changed = ("secondary_mentor_id" in update_data) and (program.secondary_mentor_id != update_data["secondary_mentor_id"])
        
        if primary_changed or secondary_changed:
            await ProgramService.log_audit(
                db,
                action="ASSIGN_MENTOR",
                details=f"Mentors changed for program {program.code}. Previous: Primary={program.primary_mentor_id}, Secondary={program.secondary_mentor_id}. New: Primary={update_data.get('primary_mentor_id', program.primary_mentor_id)}, Secondary={update_data.get('secondary_mentor_id', program.secondary_mentor_id)}",
                user_id=current_user.id
            )
            
        # Log status transitions
        status_changed = ("status" in update_data) and (program.status != update_data["status"])
        if status_changed:
            old_status = program.status
            new_status = update_data["status"]
            action = "EDIT_PROGRAM"
            if new_status == "Published":
                action = "PUBLISH_PROGRAM"
            elif new_status == "Applications Open":
                action = "PUBLISH_PROGRAM"
            elif new_status == "Archived":
                action = "ARCHIVE_PROGRAM"
            elif new_status == "Applications Closed":
                action = "CLOSE_APPLICATIONS"
                
            await ProgramService.log_audit(
                db,
                action=action,
                details=f"Program status changed from '{old_status}' to '{new_status}' for {program.code}",
                user_id=current_user.id
            )
            
        # Perform main program model updates
        for field, value in update_data.items():
            if hasattr(program, field):
                setattr(program, field, value)
                
        # Handle modules synchronization if provided
        if program_in.modules is not None:
            program.modules.clear()
            import uuid
            for i, item in enumerate(program_in.modules):
                mod_obj = ProgramModule(
                    id=uuid.uuid4(),
                    module_title=item.module_title,
                    module_description=item.module_description,
                    module_order=item.module_order if item.module_order is not None else i,
                    estimated_duration=item.estimated_duration
                )
                program.modules.append(mod_obj)
                
        program.updated_by = current_user.email
        db.add(program)
        await db.flush()
        
        # Log general audit log
        if not status_changed:
            await ProgramService.log_audit(
                db,
                action="EDIT_PROGRAM",
                details=f"Program {program.code} updated.",
                user_id=current_user.id
            )
            
        program_id = program.id
        db.expire(program)
        return await ProgramService.get_program(db, program_id)

    @staticmethod
    async def delete_program(db: AsyncSession, *, program_id: UUID, current_user: User) -> Program:
        """Soft delete a program track"""
        program = await ProgramService.get_program(db, program_id)
        await program_repo.remove(db, id=program_id, deleted_by=current_user.email, soft=True)
        
        # Log audit
        await ProgramService.log_audit(
            db,
            action="DELETE_PROGRAM",
            details=f"Program '{program.title}' (Code: {program.code}) soft-deleted.",
            user_id=current_user.id
        )
        return program

    @staticmethod
    async def restore_program(db: AsyncSession, *, program_id: UUID, current_user: User) -> Program:
        """Restore a soft-deleted program track"""
        program = await program_repo.restore(db, id=program_id)
        if not program:
            raise NotFoundException("Program track not found")
            
        # Log audit
        await ProgramService.log_audit(
            db,
            action="EDIT_PROGRAM",
            details=f"Program '{program.title}' (Code: {program.code}) restored.",
            user_id=current_user.id
        )
        program_id = program.id
        db.expire(program)
        return await ProgramService.get_program(db, program_id)

    @staticmethod
    async def duplicate_program(db: AsyncSession, *, program_id: UUID, current_user: User) -> Program:
        """Clone details of an existing program track"""
        program = await ProgramService.get_program(db, program_id)
        
        new_title = f"{program.title} - Copy"
        new_code = await ProgramService._generate_unique_code(db, program.category)
        new_slug = await ProgramService._generate_unique_slug(db, new_title)
        
        program_data = {
            "title": new_title,
            "code": new_code,
            "slug": new_slug,
            "short_description": program.short_description,
            "description": program.description,
            "duration": program.duration,
            "category": program.category,
            "mode": program.mode,
            "price": program.price,
            "eligibility": program.eligibility,
            "skills_required": program.skills_required,
            "required_skills": program.required_skills,
            "skills_learned": program.skills_learned,
            "outcome": program.outcome,
            "learning_outcomes": program.learning_outcomes,
            "projects_included": program.projects_included,
            "certificate_included": program.certificate_included,
            "offer_letter_included": program.offer_letter_included,
            "certificates_issued": 0,
            "maximum_seats": program.maximum_seats,
            "status": "Draft",
            "opening_date": program.opening_date,
            "closing_date": program.closing_date,
            "max_applications": program.max_applications,
            "auto_close_seats": program.auto_close_seats,
            "allow_waitlist": program.allow_waitlist,
            "meta_title": program.meta_title,
            "meta_description": program.meta_description,
            "thumbnail_url": program.thumbnail_url,
            "brochure_url": program.brochure_url,
            "primary_mentor_id": program.primary_mentor_id,
            "secondary_mentor_id": program.secondary_mentor_id
        }
        
        new_program = Program(**program_data)
        new_program.created_by = current_user.email
        new_program.updated_by = current_user.email
        
        import uuid
        for mod in program.modules:
            new_mod = ProgramModule(
                id=uuid.uuid4(),
                module_title=mod.module_title,
                module_description=mod.module_description,
                module_order=mod.module_order,
                estimated_duration=mod.estimated_duration,
                unlock_type=mod.unlock_type,
                unlock_date=mod.unlock_date,
                is_manually_unlocked=mod.is_manually_unlocked,
                prerequisite_module_id=mod.prerequisite_module_id,
                is_published=mod.is_published
            )
            for res in mod.resources:
                new_res = ModuleResource(
                    id=uuid.uuid4(),
                    resource_title=res.resource_title,
                    resource_description=res.resource_description,
                    resource_category=res.resource_category,
                    resource_type=res.resource_type,
                    storage_url=res.storage_url,
                    external_url=res.external_url,
                    display_order=res.display_order
                )
                new_mod.resources.append(new_res)
            new_program.modules.append(new_mod)
            
        db.add(new_program)
        await db.flush()
        
        # Log audit
        await ProgramService.log_audit(
            db,
            action="DUPLICATE_PROGRAM",
            details=f"Program {program.code} duplicated as {new_program.code}",
            user_id=current_user.id
        )
        
        new_id = new_program.id
        db.expire(new_program)
        db.expire(program)
        return await ProgramService.get_program(db, new_id)

    @staticmethod
    async def get_global_stats(db: AsyncSession) -> Dict[str, Any]:
        """Calculates dashboard summary metrics and lists for charts"""
        # Get status counts
        stmt = select(Program.status, func.count(Program.id)).where(Program.deleted_at.is_(None)).group_by(Program.status)
        res = await db.execute(stmt)
        status_map = {r[0]: r[1] for r in res.all()}
        
        total_programs = sum(status_map.values())
        active_programs = status_map.get("Published", 0) + status_map.get("Applications Open", 0) + status_map.get("Ongoing", 0)
        inactive_programs = total_programs - active_programs
        
        # Sum of maximum seats
        stmt_seats = select(func.sum(Program.maximum_seats)).where(Program.deleted_at.is_(None))
        res_seats = await db.execute(stmt_seats)
        total_seats = res_seats.scalar() or 0
        
        # Total applicants
        from models.application import Application
        stmt_app = select(func.count(Application.id)).where(Application.deleted_at.is_(None))
        res_app = await db.execute(stmt_app)
        total_applicants = res_app.scalar() or 0
        
        # Popularity
        stmt_pop = select(Program.title, func.count(Application.id))\
            .outerjoin(Application, Application.program_id == Program.id)\
            .where(Program.deleted_at.is_(None))\
            .group_by(Program.id, Program.title)\
            .order_by(func.count(Application.id).desc())\
            .limit(10)
        res_pop = await db.execute(stmt_pop)
        popularity = [{"name": r[0], "applications": r[1]} for r in res_pop.all()]
        
        # Seat Utilization
        stmt_filled = select(
            Program.title, 
            Program.maximum_seats,
            func.count(Application.id).filter(Application.status.in_(["Selected", "Joined"]))
        ).outerjoin(Application, Application.program_id == Program.id)\
         .where(Program.deleted_at.is_(None))\
         .group_by(Program.id, Program.title, Program.maximum_seats)
        res_filled = await db.execute(stmt_filled)
        seat_utilization = [{
            "name": r[0],
            "max_seats": r[1],
            "filled_seats": r[2]
        } for r in res_filled.all()]
        
        return {
            "total_programs": total_programs,
            "active_programs": active_programs,
            "inactive_programs": inactive_programs,
            "total_seats": total_seats,
            "total_applicants": total_applicants,
            "status_counts": status_map,
            "popularity": popularity,
            "seat_utilization": seat_utilization
        }

    @staticmethod
    async def get_program_stats(db: AsyncSession, program_id: UUID) -> Dict[str, Any]:
        """Calculates program specific application funnel statistics"""
        program = await ProgramService.get_program(db, program_id)
        
        from models.application import Application
        stmt = select(Application.status, func.count(Application.id))\
            .where(Application.program_id == program_id, Application.deleted_at.is_(None))\
            .group_by(Application.status)
        res = await db.execute(stmt)
        status_map = {r[0]: r[1] for r in res.all()}
        
        total_applications = sum(status_map.values())
        selected = status_map.get("Selected", 0)
        rejected = status_map.get("Rejected", 0)
        joined = status_map.get("Joined", 0)
        under_review = status_map.get("Under Review", 0)
        
        from models.interview import Interview
        stmt_int = select(func.count(Interview.id))\
            .join(Application, Application.id == Interview.application_id)\
            .where(Application.program_id == program_id, Application.deleted_at.is_(None))
        res_int = await db.execute(stmt_int)
        interviews = res_int.scalar() or 0
        
        certificates_generated = program.certificates_issued
        offer_letters = status_map.get("Offer Sent", 0) + selected + joined
        
        seat_utilization_pct = (joined / program.maximum_seats * 100) if program.maximum_seats > 0 else 0
        
        return {
            "program_id": program_id,
            "title": program.title,
            "code": program.code,
            "total_applications": total_applications,
            "selected": selected,
            "rejected": rejected,
            "under_review": under_review,
            "interviews_scheduled": interviews,
            "offer_letters_sent": offer_letters,
            "joined": joined,
            "certificates_generated": certificates_generated,
            "max_seats": program.maximum_seats,
            "seat_utilization_pct": round(seat_utilization_pct, 2)
        }

