"""
Service layer for Learning Activity (module_assignments) & Submission management.
All business logic lives here. No logic in the router layer.
"""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_
from sqlalchemy.orm import selectinload
from typing import List, Tuple, Optional
from uuid import UUID
from datetime import datetime, timezone
import json

from models.module_assignment import ModuleAssignment
from models.assignment_submission import AssignmentSubmission
from models.submission_comment import SubmissionComment
from models.program_module import ProgramModule
from models.application import Application
from models.user import User
from models.audit_log import AuditLog
from models.notification import Notification

from schemas.module_assignment import (
    ModuleAssignmentCreate, ModuleAssignmentUpdate,
    AssignmentSubmissionCreate, AssignmentSubmissionDraft,
    AssignmentSubmissionReview,
    SubmissionCommentCreate,
    ActivityDashboardStats, ActivityAnalyticsOut,
)

from repositories.module_assignment import (
    module_assignment_repo,
    assignment_submission_repo,
    submission_comment_repo,
)
from repositories.program_module import program_module_repo
from core.exceptions import NotFoundException, ForbiddenException, TechluraException


# ─────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────

def _parse_json_list(raw: Optional[str]) -> Optional[List[str]]:
    """Safely deserialise a stored JSON string into a Python list."""
    if not raw:
        return None
    try:
        result = json.loads(raw)
        return result if isinstance(result, list) else None
    except (json.JSONDecodeError, TypeError):
        return None


def _dump_json_list(items: Optional[List[str]]) -> Optional[str]:
    """Serialise a list to a JSON string for DB storage."""
    if items is None:
        return None
    return json.dumps(items)


def _is_admin_or_mentor(user: User) -> bool:
    role_name = user.role.name if user.role else None
    return user.is_superuser or role_name in ["admin", "super_admin", "hr", "mentor"]


def _is_admin(user: User) -> bool:
    role_name = user.role.name if user.role else None
    return user.is_superuser or role_name in ["admin", "super_admin", "hr"]


def _enrich_activity(activity: ModuleAssignment) -> ModuleAssignment:
    """No-op because Pydantic handles parsing list fields on output serialization."""
    return activity


class ModuleAssignmentService:

    # ─────────────────────────────────────────────
    # Audit & Notification helpers
    # ─────────────────────────────────────────────

    @staticmethod
    async def _audit(db: AsyncSession, action: str, details: str, user_id: Optional[UUID]):
        log = AuditLog(action=action, details=details, user_id=user_id)
        db.add(log)
        await db.flush()

    @staticmethod
    async def _notify(db: AsyncSession, user_id: UUID, title: str, message: str):
        notif = Notification(user_id=user_id, title=title, message=message)
        db.add(notif)
        await db.flush()

    # ─────────────────────────────────────────────
    # Enrollment guard
    # ─────────────────────────────────────────────

    @staticmethod
    async def _assert_enrolled(db: AsyncSession, email: str, program_id: UUID):
        stmt = select(Application).where(
            Application.email == email,
            Application.program_id == program_id,
            Application.status == "Joined",
            Application.deleted_at.is_(None),
        )
        res = await db.execute(stmt)
        if not res.scalar_one_or_none():
            raise ForbiddenException("You are not enrolled in this internship program.")

    # ─────────────────────────────────────────────
    # Learning Activity CRUD
    # ─────────────────────────────────────────────

    @staticmethod
    async def list_activities(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        search: Optional[str] = None,
        module_id: Optional[UUID] = None,
        assignment_type: Optional[str] = None,
        is_mandatory: Optional[bool] = None,
        current_user: User,
    ) -> Tuple[List[ModuleAssignment], int, int, int, int]:
        if not _is_admin_or_mentor(current_user) and module_id:
            # Intern: verify they are enrolled in the module's program
            module = await program_module_repo.get(db, module_id)
            if module:
                await ModuleAssignmentService._assert_enrolled(
                    db, current_user.email, module.program_id
                )

        items, total, p, pages, l = await module_assignment_repo.get_multi_activities(
            db,
            page=page,
            limit=limit,
            search=search,
            module_id=module_id,
            assignment_type=assignment_type,
            is_mandatory=is_mandatory,
        )
        for item in items:
            _enrich_activity(item)
            if not _is_admin_or_mentor(current_user):
                latest = await assignment_submission_repo.get_latest_attempt(
                    db, item.id, current_user.id
                )
                item.my_submission_status = latest.status if latest else None  # type: ignore[attr-defined]
                item.my_attempt_number = latest.attempt_number if latest else None  # type: ignore[attr-defined]
        return items, total, p, pages, l

    @staticmethod
    async def get_activity(
        db: AsyncSession, activity_id: UUID, current_user: User
    ) -> ModuleAssignment:
        activity = await module_assignment_repo.get_with_relations(db, activity_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        if not _is_admin_or_mentor(current_user):
            await ModuleAssignmentService._assert_enrolled(
                db, current_user.email, activity.module.program_id
            )

        _enrich_activity(activity)

        # Attach intern's own submission status
        latest = await assignment_submission_repo.get_latest_attempt(
            db, activity_id, current_user.id
        )
        activity.my_submission_status = latest.status if latest else None  # type: ignore[attr-defined]
        activity.my_attempt_number = latest.attempt_number if latest else None  # type: ignore[attr-defined]

        return activity

    @staticmethod
    async def create_activity(
        db: AsyncSession, *, activity_in: ModuleAssignmentCreate, current_user: User
    ) -> ModuleAssignment:
        if not _is_admin(current_user):
            raise ForbiddenException("Only administrators can create learning activities.")

        module = await program_module_repo.get(db, activity_in.module_id)
        if not module:
            raise NotFoundException("Learning module not found")

        data = activity_in.model_dump()
        # Serialise JSON list fields
        data["checklist"] = _dump_json_list(data.get("checklist"))
        data["reference_files"] = _dump_json_list(data.get("reference_files"))

        db_obj = ModuleAssignment(**data)
        db_obj.created_by = current_user.email
        db_obj.updated_by = current_user.email
        db.add(db_obj)
        await db.flush()

        await ModuleAssignmentService._audit(
            db,
            action="Activity Created",
            details=f"Learning activity '{db_obj.assignment_title}' created in module '{module.module_title}'.",
            user_id=current_user.id,
        )

        refreshed = await module_assignment_repo.get_with_relations(db, db_obj.id)
        return _enrich_activity(refreshed)  # type: ignore[arg-type]

    @staticmethod
    async def update_activity(
        db: AsyncSession,
        *,
        activity_id: UUID,
        activity_in: ModuleAssignmentUpdate,
        current_user: User,
    ) -> ModuleAssignment:
        if not _is_admin(current_user):
            raise ForbiddenException("Only administrators can update learning activities.")

        activity = await module_assignment_repo.get(db, activity_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        update_data = activity_in.model_dump(exclude_unset=True)
        if "checklist" in update_data:
            update_data["checklist"] = _dump_json_list(update_data["checklist"])
        if "reference_files" in update_data:
            update_data["reference_files"] = _dump_json_list(update_data["reference_files"])

        for field, value in update_data.items():
            if hasattr(activity, field):
                setattr(activity, field, value)

        activity.updated_by = current_user.email
        db.add(activity)
        await db.flush()

        await ModuleAssignmentService._audit(
            db,
            action="Activity Updated",
            details=f"Learning activity '{activity.assignment_title}' updated.",
            user_id=current_user.id,
        )

        refreshed = await module_assignment_repo.get_with_relations(db, activity_id)
        return _enrich_activity(refreshed)  # type: ignore[arg-type]

    @staticmethod
    async def delete_activity(
        db: AsyncSession, *, activity_id: UUID, current_user: User
    ) -> ModuleAssignment:
        if not _is_admin(current_user):
            raise ForbiddenException("Only administrators can delete learning activities.")

        activity = await module_assignment_repo.get(db, activity_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        await module_assignment_repo.remove(
            db, id=activity_id, deleted_by=current_user.email, soft=True
        )

        await ModuleAssignmentService._audit(
            db,
            action="Activity Deleted",
            details=f"Learning activity '{activity.assignment_title}' soft-deleted.",
            user_id=current_user.id,
        )
        _enrich_activity(activity)
        return activity

    @staticmethod
    async def duplicate_activity(
        db: AsyncSession, *, activity_id: UUID, current_user: User
    ) -> ModuleAssignment:
        if not _is_admin(current_user):
            raise ForbiddenException("Only administrators can duplicate learning activities.")

        activity = await module_assignment_repo.get(db, activity_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        new_obj = ModuleAssignment(
            module_id=activity.module_id,
            assignment_title=f"{activity.assignment_title} (Copy)",
            assignment_description=activity.assignment_description,
            assignment_type=activity.assignment_type,
            instructions=activity.instructions,
            checklist=activity.checklist,
            expected_output=activity.expected_output,
            reference_files=activity.reference_files,
            maximum_marks=activity.maximum_marks,
            weightage=activity.weightage,
            due_date=activity.due_date,
            submission_mode=activity.submission_mode,
            allowed_file_types=activity.allowed_file_types,
            max_file_size_mb=activity.max_file_size_mb,
            max_submission_files=activity.max_submission_files,
            allow_resubmission=activity.allow_resubmission,
            max_attempts=activity.max_attempts,
            is_mandatory=activity.is_mandatory,
            display_order=activity.display_order + 1,
        )
        new_obj.created_by = current_user.email
        new_obj.updated_by = current_user.email
        db.add(new_obj)
        await db.flush()

        await ModuleAssignmentService._audit(
            db,
            action="Activity Duplicated",
            details=f"Learning activity '{activity.assignment_title}' duplicated.",
            user_id=current_user.id,
        )

        refreshed = await module_assignment_repo.get_with_relations(db, new_obj.id)
        return _enrich_activity(refreshed)  # type: ignore[arg-type]

    # ─────────────────────────────────────────────
    # Submission Workflow
    # ─────────────────────────────────────────────

    @staticmethod
    async def list_submissions(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        assignment_id: Optional[UUID] = None,
        intern_id: Optional[UUID] = None,
        status: Optional[str] = None,
        current_user: User,
    ) -> Tuple[List[AssignmentSubmission], int, int, int, int]:
        # Interns may only see their own submissions
        if not _is_admin_or_mentor(current_user):
            intern_id = current_user.id

        return await assignment_submission_repo.get_multi_submissions(
            db,
            page=page,
            limit=limit,
            assignment_id=assignment_id,
            intern_id=intern_id,
            status=status,
        )

    @staticmethod
    async def get_submission(
        db: AsyncSession, submission_id: UUID, current_user: User
    ) -> AssignmentSubmission:
        sub = await assignment_submission_repo.get_with_relations(db, submission_id)
        if not sub:
            raise NotFoundException("Submission not found")

        # Interns can only view their own submissions
        if not _is_admin_or_mentor(current_user) and sub.intern_id != current_user.id:
            raise ForbiddenException("You do not have permission to view this submission.")

        return sub

    @staticmethod
    async def save_draft(
        db: AsyncSession,
        *,
        assignment_id: UUID,
        draft_in: AssignmentSubmissionDraft,
        current_user: User,
    ) -> AssignmentSubmission:
        """Auto-save a text answer as a Draft. Does not increment attempt counter."""
        activity = await module_assignment_repo.get(db, assignment_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        # Enrollment check
        module = await program_module_repo.get(db, activity.module_id)
        if module:
            await ModuleAssignmentService._assert_enrolled(
                db, current_user.email, module.program_id
            )

        existing_draft = await assignment_submission_repo.get_draft(
            db, assignment_id, current_user.id
        )

        if existing_draft:
            existing_draft.text_answer = draft_in.text_answer
            existing_draft.updated_by = current_user.email
            db.add(existing_draft)
            await db.flush()
            refreshed = await assignment_submission_repo.get_with_relations(db, existing_draft.id)
            return refreshed  # type: ignore[return-value]

        # Create new draft
        draft = AssignmentSubmission(
            assignment_id=assignment_id,
            intern_id=current_user.id,
            submission_type=activity.submission_mode,
            text_answer=draft_in.text_answer,
            status="Draft",
            attempt_number=1,
            created_by=current_user.email,
            updated_by=current_user.email,
        )
        db.add(draft)
        await db.flush()
        refreshed = await assignment_submission_repo.get_with_relations(db, draft.id)
        return refreshed  # type: ignore[return-value]

    @staticmethod
    async def submit_activity(
        db: AsyncSession,
        *,
        assignment_id: UUID,
        submission_in: AssignmentSubmissionCreate,
        current_user: User,
    ) -> AssignmentSubmission:
        """Intern submits or re-submits a learning activity."""
        activity = await module_assignment_repo.get(db, assignment_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        module = await program_module_repo.get(db, activity.module_id)
        if module:
            await ModuleAssignmentService._assert_enrolled(
                db, current_user.email, module.program_id
            )

        # Check attempt limits
        latest = await assignment_submission_repo.get_latest_attempt(
            db, assignment_id, current_user.id
        )

        if latest:
            # Block if resubmission not allowed
            if not activity.allow_resubmission:
                raise ForbiddenException("This activity does not allow resubmission.")
            # Block if max attempts reached
            if latest.attempt_number >= activity.max_attempts:
                raise ForbiddenException(
                    f"Maximum submission attempts ({activity.max_attempts}) reached."
                )
            # Block if current submission is still under review
            if latest.status in ["Submitted", "Under Review"]:
                raise ForbiddenException(
                    "Your current submission is still under review. Please wait."
                )
            next_attempt = latest.attempt_number + 1
        else:
            next_attempt = 1

        now = datetime.now(timezone.utc)

        # If a draft exists, upgrade it to Submitted
        existing_draft = await assignment_submission_repo.get_draft(
            db, assignment_id, current_user.id
        )

        if existing_draft and latest and latest.status == "Draft":
            # Upgrade existing draft
            sub = existing_draft
            sub.submission_url = submission_in.submission_url or sub.submission_url
            sub.text_answer = submission_in.text_answer or sub.text_answer
            sub.remarks = submission_in.remarks
            sub.status = "Submitted"
            sub.submitted_at = now
            sub.attempt_number = next_attempt
            sub.updated_by = current_user.email
        else:
            sub = AssignmentSubmission(
                assignment_id=assignment_id,
                intern_id=current_user.id,
                submission_type=submission_in.submission_type or activity.submission_mode,
                submission_url=submission_in.submission_url,
                text_answer=submission_in.text_answer,
                remarks=submission_in.remarks,
                status="Submitted",
                submitted_at=now,
                attempt_number=next_attempt,
                created_by=current_user.email,
                updated_by=current_user.email,
            )

        db.add(sub)
        await db.flush()

        await ModuleAssignmentService._audit(
            db,
            action="Activity Submitted",
            details=f"Intern '{current_user.email}' submitted activity '{activity.assignment_title}' (attempt {next_attempt}).",
            user_id=current_user.id,
        )

        # Notify admins/mentors about new submission
        await ModuleAssignmentService._notify(
            db,
            user_id=current_user.id,
            title="Activity Submitted",
            message=f"Your submission for '{activity.assignment_title}' has been received (attempt {next_attempt}).",
        )

        refreshed = await assignment_submission_repo.get_with_relations(db, sub.id)
        return refreshed  # type: ignore[return-value]

    @staticmethod
    async def review_submission(
        db: AsyncSession,
        *,
        submission_id: UUID,
        review_in: AssignmentSubmissionReview,
        current_user: User,
    ) -> AssignmentSubmission:
        """Mentor or Admin reviews and grades a submission."""
        if not _is_admin_or_mentor(current_user):
            raise ForbiddenException("Only mentors and administrators can review submissions.")

        sub = await assignment_submission_repo.get_with_relations(db, submission_id)
        if not sub:
            raise NotFoundException("Submission not found")

        now = datetime.now(timezone.utc)
        sub.status = review_in.status
        sub.marks = review_in.marks
        sub.feedback = review_in.feedback
        sub.reviewer_id = current_user.id
        sub.reviewed_at = now
        sub.updated_by = current_user.email
        db.add(sub)
        await db.flush()

        await ModuleAssignmentService._audit(
            db,
            action=f"Submission {review_in.status}",
            details=f"Reviewer '{current_user.email}' set submission {submission_id} to '{review_in.status}'.",
            user_id=current_user.id,
        )

        # Notify intern
        await ModuleAssignmentService._notify(
            db,
            user_id=sub.intern_id,
            title=f"Activity {review_in.status}",
            message=(
                f"Your submission for '{sub.assignment.assignment_title}' has been "
                f"{review_in.status.lower()}."
                + (f" Marks: {review_in.marks}/{sub.assignment.maximum_marks}." if review_in.marks is not None else "")
                + (f" Feedback: {review_in.feedback}" if review_in.feedback else "")
            ),
        )

        # If approved, check certificate eligibility and update enrollment progress
        if review_in.status == "Approved":
            from models.internship_batch import InternshipBatch
            from models.intern_enrollment import InternEnrollment
            from services.intern_enrollment import InternEnrollmentService
            
            # Recalculate enrollment progress first
            mod_stmt = select(ProgramModule.program_id).where(ProgramModule.id == sub.assignment.module_id)
            mod_res = await db.execute(mod_stmt)
            program_id = mod_res.scalar_one_or_none()
            if program_id:
                enroll_stmt = select(InternEnrollment.id).join(InternshipBatch).where(
                    InternEnrollment.intern_id == sub.intern_id,
                    InternshipBatch.program_id == program_id,
                    InternEnrollment.deleted_at.is_(None),
                    InternshipBatch.deleted_at.is_(None)
                )
                enroll_res = await db.execute(enroll_stmt)
                enrollment_id = enroll_res.scalar_one_or_none()
                if enrollment_id:
                    await InternEnrollmentService.update_progress(db, enrollment_id=enrollment_id)

            await ModuleAssignmentService._check_certificate_eligibility(
                db, intern_id=sub.intern_id, activity=sub.assignment
            )

        refreshed = await assignment_submission_repo.get_with_relations(db, submission_id)
        return refreshed  # type: ignore[return-value]

    # ─────────────────────────────────────────────
    # Certificate eligibility
    # ─────────────────────────────────────────────

    @staticmethod
    async def _check_certificate_eligibility(
        db: AsyncSession, intern_id: UUID, activity: ModuleAssignment
    ):
        """
        Sets Application.ready_for_certificate = True if:
          - ALL mandatory activities in the intern's program are Approved, AND
          - ALL modules in the program are completed.
        Does NOT generate the certificate.
        """
        from services.program_module import ProgramModuleService

        module = await program_module_repo.get(db, activity.module_id)
        if not module:
            return

        program_id = module.program_id

        # Find intern's Application record
        stmt_app = select(Application).where(
            Application.program_id == program_id,
            Application.status == "Joined",
            Application.deleted_at.is_(None),
        )
        res_app = await db.execute(stmt_app)
        apps = res_app.scalars().all()
        intern_app = None
        for app in apps:
            # Match via user email — interns registered under same email
            stmt_user = select(User).where(User.id == intern_id)
            res_u = await db.execute(stmt_user)
            u = res_u.scalar_one_or_none()
            if u and app.email == u.email:
                intern_app = app
                break

        if not intern_app:
            return

        # 1. Check all modules in the program are completed by this intern
        stmt_mods = select(ProgramModule.id).where(
            ProgramModule.program_id == program_id,
            ProgramModule.is_published == True,
            ProgramModule.deleted_at.is_(None),
        )
        res_mods = await db.execute(stmt_mods)
        module_ids = list(res_mods.scalars().all())

        for mod_id in module_ids:
            completed = await ProgramModuleService.check_module_completion(
                db, mod_id, intern_id
            )
            if not completed:
                return  # Still has incomplete modules

        # 2. All done → set flag
        intern_app.ready_for_certificate = True
        db.add(intern_app)
        await db.flush()

        # Notify intern
        await ModuleAssignmentService._notify(
            db,
            user_id=intern_id,
            title="🎉 Certificate Eligibility Reached",
            message=(
                "Congratulations! You have completed all modules and learning activities. "
                "You are now eligible for your internship certificate."
            ),
        )

    # ─────────────────────────────────────────────
    # Comments (Threaded)
    # ─────────────────────────────────────────────

    @staticmethod
    async def get_comments(
        db: AsyncSession, submission_id: UUID, current_user: User
    ) -> List[SubmissionComment]:
        sub = await assignment_submission_repo.get_with_relations(db, submission_id)
        if not sub:
            raise NotFoundException("Submission not found")

        # Interns can only view their own
        if not _is_admin_or_mentor(current_user) and sub.intern_id != current_user.id:
            raise ForbiddenException("Access denied.")

        return await submission_comment_repo.get_thread(db, submission_id)

    @staticmethod
    async def add_comment(
        db: AsyncSession,
        *,
        submission_id: UUID,
        comment_in: SubmissionCommentCreate,
        current_user: User,
    ) -> SubmissionComment:
        sub = await assignment_submission_repo.get_with_relations(db, submission_id)
        if not sub:
            raise NotFoundException("Submission not found")

        if not _is_admin_or_mentor(current_user) and sub.intern_id != current_user.id:
            raise ForbiddenException("You cannot comment on this submission.")

        comment = SubmissionComment(
            submission_id=submission_id,
            author_id=current_user.id,
            parent_id=comment_in.parent_id,
            comment_text=comment_in.comment_text,
            created_by=current_user.email,
            updated_by=current_user.email,
        )
        db.add(comment)
        await db.flush()

        # Notify the other party
        notify_user_id = (
            sub.intern_id if _is_admin_or_mentor(current_user) else sub.reviewer_id
        )
        if notify_user_id and notify_user_id != current_user.id:
            await ModuleAssignmentService._notify(
                db,
                user_id=notify_user_id,
                title="New Comment on Submission",
                message=f"{current_user.full_name or current_user.email} left a comment: \"{comment_in.comment_text[:80]}...\"",
            )

        stmt = (
            select(SubmissionComment)
            .options(
                selectinload(SubmissionComment.author),
                selectinload(SubmissionComment.replies),
            )
            .where(SubmissionComment.id == comment.id)
        )
        res = await db.execute(stmt)
        refreshed_comment = res.scalar_one()
        return refreshed_comment

    # ─────────────────────────────────────────────
    # Dashboard Stats
    # ─────────────────────────────────────────────

    @staticmethod
    async def get_dashboard_stats(
        db: AsyncSession, *, current_user: User
    ) -> ActivityDashboardStats:
        if _is_admin_or_mentor(current_user):
            # Global stats
            status_map = await assignment_submission_repo.count_by_status(db)
            stmt_total = select(func.count(ModuleAssignment.id)).where(
                ModuleAssignment.deleted_at.is_(None)
            )
            res_total = await db.execute(stmt_total)
            total = res_total.scalar() or 0
            return ActivityDashboardStats(
                total_activities=total,
                pending_reviews=status_map.get("Submitted", 0) + status_map.get("Under Review", 0),
                approved=status_map.get("Approved", 0),
                rejected=status_map.get("Rejected", 0),
                needs_revision=status_map.get("Needs Revision", 0),
            )

        # Intern stats
        status_map = await assignment_submission_repo.count_by_status(
            db, intern_id=current_user.id
        )
        total_submitted = sum(
            status_map.get(s, 0) for s in ["Submitted", "Under Review", "Approved", "Rejected", "Needs Revision"]
        )
        approved = status_map.get("Approved", 0)

        # Total activities the intern is enrolled in
        # Find all programs intern is enrolled in
        stmt_enroll = select(Application).options(
            selectinload(Application.program)
        ).where(
            Application.email == current_user.email,
            Application.status == "Joined",
            Application.deleted_at.is_(None),
        )
        res_enroll = await db.execute(stmt_enroll)
        apps = list(res_enroll.scalars().all())
        program_ids = [a.program_id for a in apps]
        ready_cert = any(a.ready_for_certificate for a in apps)

        program_title = apps[0].program.title if apps and apps[0].program else None
        program_slug = apps[0].program.slug if apps and apps[0].program else None

        total_activities = 0
        modules_completed = 0
        total_modules = 0
        if program_ids:
            from models.program_module import ProgramModule as PM
            stmt_mods = select(PM.id).where(
                PM.program_id.in_(program_ids),
                PM.deleted_at.is_(None),
            )
            res_mods = await db.execute(stmt_mods)
            mod_ids = list(res_mods.scalars().all())
            total_modules = len(mod_ids)
            if mod_ids:
                stmt_acts = select(func.count(ModuleAssignment.id)).where(
                    ModuleAssignment.module_id.in_(mod_ids),
                    ModuleAssignment.deleted_at.is_(None),
                )
                res_acts = await db.execute(stmt_acts)
                total_activities = res_acts.scalar() or 0

                from services.program_module import ProgramModuleService
                for m_id in mod_ids:
                    is_completed = await ProgramModuleService.check_module_completion(db, m_id, current_user.id)
                    if is_completed:
                        modules_completed += 1

        overall_pct = round((approved / total_activities * 100), 1) if total_activities > 0 else 0.0

        return ActivityDashboardStats(
            total_activities=total_activities,
            pending_reviews=0,
            approved=approved,
            rejected=status_map.get("Rejected", 0),
            needs_revision=status_map.get("Needs Revision", 0),
            my_submitted=total_submitted,
            my_approved=approved,
            my_pending=total_activities - approved,
            overall_progress_pct=overall_pct,
            ready_for_certificate=ready_cert,
            modules_completed=modules_completed,
            total_modules=total_modules,
            program_title=program_title,
            program_slug=program_slug,
        )

    # ─────────────────────────────────────────────
    # Analytics
    # ─────────────────────────────────────────────

    @staticmethod
    async def get_activity_analytics(
        db: AsyncSession, *, activity_id: UUID, current_user: User
    ) -> ActivityAnalyticsOut:
        if not _is_admin_or_mentor(current_user):
            raise ForbiddenException("Only admins and mentors can view analytics.")

        activity = await module_assignment_repo.get(db, activity_id)
        if not activity:
            raise NotFoundException("Learning activity not found")

        # Total submissions
        stmt_total = select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.deleted_at.is_(None),
            AssignmentSubmission.status.notin_(["Draft"]),
        )
        res_total = await db.execute(stmt_total)
        total_subs = res_total.scalar() or 0

        # Approved / Rejected
        stmt_approved = select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.status == "Approved",
            AssignmentSubmission.deleted_at.is_(None),
        )
        res_approved = await db.execute(stmt_approved)
        approved_count = res_approved.scalar() or 0

        stmt_rejected = select(func.count(AssignmentSubmission.id)).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.status == "Rejected",
            AssignmentSubmission.deleted_at.is_(None),
        )
        res_rejected = await db.execute(stmt_rejected)
        rejected_count = res_rejected.scalar() or 0

        # Avg marks
        stmt_marks = select(func.avg(AssignmentSubmission.marks)).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.marks.isnot(None),
            AssignmentSubmission.deleted_at.is_(None),
        )
        res_marks = await db.execute(stmt_marks)
        avg_marks = res_marks.scalar()
        avg_marks = round(float(avg_marks), 2) if avg_marks is not None else None

        # Late submissions
        late_count = 0
        if activity.due_date:
            stmt_late = select(func.count(AssignmentSubmission.id)).where(
                AssignmentSubmission.assignment_id == activity_id,
                AssignmentSubmission.submitted_at > activity.due_date,
                AssignmentSubmission.deleted_at.is_(None),
            )
            res_late = await db.execute(stmt_late)
            late_count = res_late.scalar() or 0

        # Avg review time (hours)
        avg_review_hours = None
        stmt_reviewed = select(
            AssignmentSubmission.submitted_at,
            AssignmentSubmission.reviewed_at,
        ).where(
            AssignmentSubmission.assignment_id == activity_id,
            AssignmentSubmission.reviewed_at.isnot(None),
            AssignmentSubmission.submitted_at.isnot(None),
            AssignmentSubmission.deleted_at.is_(None),
        )
        res_reviewed = await db.execute(stmt_reviewed)
        review_pairs = res_reviewed.fetchall()
        if review_pairs:
            durations = [
                (row.reviewed_at - row.submitted_at).total_seconds() / 3600.0
                for row in review_pairs
                if row.reviewed_at and row.submitted_at
            ]
            if durations:
                avg_review_hours = round(sum(durations) / len(durations), 2)

        return ActivityAnalyticsOut(
            activity_id=str(activity_id),
            activity_title=activity.assignment_title,
            total_submissions=total_subs,
            approved_count=approved_count,
            rejected_count=rejected_count,
            avg_marks=avg_marks,
            avg_review_time_hours=avg_review_hours,
            late_submission_count=late_count,
            submission_trend=[],  # Trend charts reserved for dashboard
        )


module_assignment_service = ModuleAssignmentService()
