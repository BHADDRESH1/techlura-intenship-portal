"""
Learning Activity & Submission Management Router.

All endpoints follow the pattern: validate → delegate to service → return standard envelope.
No business logic lives here.
"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional, Any, List
from uuid import UUID

from core.db.session import get_db
from api.deps import get_current_active_user
from models.user import User
from services.module_assignment import ModuleAssignmentService
from schemas.common import APIResponse, PaginatedResponse
from schemas.module_assignment import (
    ModuleAssignmentCreate, ModuleAssignmentUpdate,
    ModuleAssignmentOut,
    AssignmentSubmissionCreate, AssignmentSubmissionDraft,
    AssignmentSubmissionReview, AssignmentSubmissionOut,
    SubmissionCommentCreate, SubmissionCommentOut,
    ActivityDashboardStats, ActivityAnalyticsOut,
)

router = APIRouter()


# ─────────────────────────────────────────────
# Dashboard Stats
# ─────────────────────────────────────────────

@router.get("/stats", response_model=APIResponse[ActivityDashboardStats])
async def get_activity_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Role-aware dashboard statistics for Learning Activities."""
    stats = await ModuleAssignmentService.get_dashboard_stats(db, current_user=current_user)
    return {"success": True, "message": "Activity statistics retrieved.", "data": stats}


# ─────────────────────────────────────────────
# Learning Activity CRUD
# ─────────────────────────────────────────────

@router.get("/", response_model=APIResponse[PaginatedResponse[ModuleAssignmentOut]])
async def list_activities(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = Query(None),
    module_id: Optional[UUID] = Query(None),
    assignment_type: Optional[str] = Query(None),
    is_mandatory: Optional[bool] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """List learning activities with pagination, search, and filters."""
    items, total, p, pages, l = await ModuleAssignmentService.list_activities(
        db,
        page=page,
        limit=limit,
        search=search,
        module_id=module_id,
        assignment_type=assignment_type,
        is_mandatory=is_mandatory,
        current_user=current_user,
    )
    return {
        "success": True,
        "message": "Learning activities retrieved successfully.",
        "data": {"items": items, "total": total, "page": p, "pages": pages, "limit": l},
    }


@router.post("/", response_model=APIResponse[ModuleAssignmentOut])
async def create_activity(
    activity_in: ModuleAssignmentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Create a new Learning Activity in a module (Admin/HR only)."""
    activity = await ModuleAssignmentService.create_activity(
        db, activity_in=activity_in, current_user=current_user
    )
    return {"success": True, "message": "Learning activity created successfully.", "data": activity}


@router.get("/submissions/{submission_id}", response_model=APIResponse[AssignmentSubmissionOut])
async def get_submission(
    submission_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Fetch a single submission (ownership-gated for interns)."""
    sub = await ModuleAssignmentService.get_submission(db, submission_id, current_user=current_user)
    return {"success": True, "message": "Submission retrieved.", "data": sub}


@router.put("/submissions/{submission_id}/review", response_model=APIResponse[AssignmentSubmissionOut])
async def review_submission(
    submission_id: UUID,
    review_in: AssignmentSubmissionReview,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Review and grade a submission (Admin/Mentor). Triggers progress update and notification."""
    sub = await ModuleAssignmentService.review_submission(
        db, submission_id=submission_id, review_in=review_in, current_user=current_user
    )
    return {"success": True, "message": f"Submission {review_in.status.lower()}.", "data": sub}


@router.get("/submissions/{submission_id}/comments", response_model=APIResponse[List[SubmissionCommentOut]])
async def get_comments(
    submission_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Get the threaded comment thread for a submission."""
    comments = await ModuleAssignmentService.get_comments(db, submission_id, current_user=current_user)
    return {"success": True, "message": "Comments retrieved.", "data": comments}


@router.post("/submissions/{submission_id}/comments", response_model=APIResponse[SubmissionCommentOut])
async def add_comment(
    submission_id: UUID,
    comment_in: SubmissionCommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Add a comment or reply to a submission comment thread."""
    comment = await ModuleAssignmentService.add_comment(
        db, submission_id=submission_id, comment_in=comment_in, current_user=current_user
    )
    return {"success": True, "message": "Comment added.", "data": comment}


# ─────────────────────────────────────────────
# Routes with {activity_id} — must come AFTER /submissions/* to avoid routing conflict
# ─────────────────────────────────────────────

@router.get("/{activity_id}", response_model=APIResponse[ModuleAssignmentOut])
async def get_activity(
    activity_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Fetch a single Learning Activity (enrollment-gated for interns)."""
    activity = await ModuleAssignmentService.get_activity(db, activity_id, current_user=current_user)
    return {"success": True, "message": "Learning activity retrieved.", "data": activity}


@router.put("/{activity_id}", response_model=APIResponse[ModuleAssignmentOut])
async def update_activity(
    activity_id: UUID,
    activity_in: ModuleAssignmentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Update a Learning Activity (Admin only)."""
    activity = await ModuleAssignmentService.update_activity(
        db, activity_id=activity_id, activity_in=activity_in, current_user=current_user
    )
    return {"success": True, "message": "Learning activity updated.", "data": activity}


@router.delete("/{activity_id}", response_model=APIResponse[ModuleAssignmentOut])
async def delete_activity(
    activity_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Soft-delete a Learning Activity (Admin only)."""
    activity = await ModuleAssignmentService.delete_activity(
        db, activity_id=activity_id, current_user=current_user
    )
    return {"success": True, "message": "Learning activity deleted.", "data": activity}


@router.post("/{activity_id}/duplicate", response_model=APIResponse[ModuleAssignmentOut])
async def duplicate_activity(
    activity_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Duplicate a Learning Activity into the same module (Admin only)."""
    activity = await ModuleAssignmentService.duplicate_activity(
        db, activity_id=activity_id, current_user=current_user
    )
    return {"success": True, "message": "Learning activity duplicated.", "data": activity}


@router.get("/{activity_id}/analytics", response_model=APIResponse[ActivityAnalyticsOut])
async def get_activity_analytics(
    activity_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Activity analytics: avg score, review time, late submissions (Admin/Mentor)."""
    analytics = await ModuleAssignmentService.get_activity_analytics(
        db, activity_id=activity_id, current_user=current_user
    )
    return {"success": True, "message": "Analytics retrieved.", "data": analytics}


@router.get("/{activity_id}/submissions", response_model=APIResponse[PaginatedResponse[AssignmentSubmissionOut]])
async def list_submissions(
    activity_id: UUID,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = Query(None),
    intern_id: Optional[UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """List submissions for an activity (RBAC-filtered)."""
    items, total, p, pages, l = await ModuleAssignmentService.list_submissions(
        db,
        page=page,
        limit=limit,
        assignment_id=activity_id,
        intern_id=intern_id,
        status=status,
        current_user=current_user,
    )
    return {
        "success": True,
        "message": "Submissions retrieved.",
        "data": {"items": items, "total": total, "page": p, "pages": pages, "limit": l},
    }


@router.post("/{activity_id}/submissions", response_model=APIResponse[AssignmentSubmissionOut])
async def submit_activity(
    activity_id: UUID,
    submission_in: AssignmentSubmissionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Submit a Learning Activity (Intern only). Handles first and re-submissions."""
    sub = await ModuleAssignmentService.submit_activity(
        db, assignment_id=activity_id, submission_in=submission_in, current_user=current_user
    )
    return {"success": True, "message": "Activity submitted successfully.", "data": sub}


@router.put("/{activity_id}/submissions/draft", response_model=APIResponse[AssignmentSubmissionOut])
async def save_draft(
    activity_id: UUID,
    draft_in: AssignmentSubmissionDraft,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
) -> Any:
    """Auto-save a Draft submission. Does not count as an attempt."""
    sub = await ModuleAssignmentService.save_draft(
        db, assignment_id=activity_id, draft_in=draft_in, current_user=current_user
    )
    return {"success": True, "message": "Draft saved.", "data": sub}
