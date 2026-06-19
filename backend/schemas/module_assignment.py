from pydantic import BaseModel, Field, field_validator
from typing import Optional, List, Any
from uuid import UUID
from datetime import datetime
import json


# ─────────────────────────────────────────────
# Activity (Module Assignment) Schemas
# ─────────────────────────────────────────────

VALID_ACTIVITY_TYPES = [
    "Coding Assignment", "Project", "Documentation",
    "GitHub Repository", "Google Drive Submission",
    "File Upload", "External Link", "Research Task", "Mini Project",
]

VALID_SUBMISSION_MODES = [
    "File Upload", "GitHub URL", "Google Drive URL",
    "External URL", "Text Answer",
]

VALID_SUBMISSION_STATUSES = [
    "Pending", "Draft", "Submitted", "Under Review",
    "Approved", "Rejected", "Needs Revision",
]


class ModuleAssignmentBase(BaseModel):
    assignment_title: str
    assignment_description: Optional[str] = None
    assignment_type: Optional[str] = "Project"
    instructions: Optional[str] = None
    checklist: Optional[List[str]] = None           # Parsed list; stored as JSON
    expected_output: Optional[str] = None
    reference_files: Optional[List[str]] = None     # Parsed list; stored as JSON
    maximum_marks: Optional[int] = 100
    weightage: Optional[float] = 0.0
    due_date: Optional[datetime] = None
    submission_mode: Optional[str] = "Text Answer"
    allowed_file_types: Optional[str] = None
    max_file_size_mb: Optional[int] = 10
    max_submission_files: Optional[int] = 1
    allow_resubmission: Optional[bool] = True
    max_attempts: Optional[int] = 3
    is_mandatory: Optional[bool] = True
    display_order: Optional[int] = 0

    @field_validator("assignment_type")
    @classmethod
    def validate_type(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in VALID_ACTIVITY_TYPES:
            raise ValueError(f"assignment_type must be one of: {VALID_ACTIVITY_TYPES}")
        return v

    @field_validator("submission_mode")
    @classmethod
    def validate_mode(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in VALID_SUBMISSION_MODES:
            raise ValueError(f"submission_mode must be one of: {VALID_SUBMISSION_MODES}")
        return v


class ModuleAssignmentCreate(ModuleAssignmentBase):
    module_id: UUID


class ModuleAssignmentUpdate(BaseModel):
    assignment_title: Optional[str] = None
    assignment_description: Optional[str] = None
    assignment_type: Optional[str] = None
    instructions: Optional[str] = None
    checklist: Optional[List[str]] = None
    expected_output: Optional[str] = None
    reference_files: Optional[List[str]] = None
    maximum_marks: Optional[int] = None
    weightage: Optional[float] = None
    due_date: Optional[datetime] = None
    submission_mode: Optional[str] = None
    allowed_file_types: Optional[str] = None
    max_file_size_mb: Optional[int] = None
    max_submission_files: Optional[int] = None
    allow_resubmission: Optional[bool] = None
    max_attempts: Optional[int] = None
    is_mandatory: Optional[bool] = None
    display_order: Optional[int] = None


class ModuleAssignmentOut(BaseModel):
    id: UUID
    module_id: UUID
    assignment_title: str
    assignment_description: Optional[str] = None
    assignment_type: str
    instructions: Optional[str] = None
    checklist: Optional[List[str]] = None
    expected_output: Optional[str] = None
    reference_files: Optional[List[str]] = None
    maximum_marks: int
    weightage: float
    due_date: Optional[datetime] = None
    submission_mode: str
    allowed_file_types: Optional[str] = None
    max_file_size_mb: int
    max_submission_files: int
    allow_resubmission: bool
    max_attempts: int
    is_mandatory: bool
    display_order: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None
    # Computed
    submissions_count: Optional[int] = 0
    approved_count: Optional[int] = 0
    # Intern's own submission status (populated when intern fetches)
    my_submission_status: Optional[str] = None
    my_attempt_number: Optional[int] = None

    @field_validator("checklist", "reference_files", mode="before")
    @classmethod
    def parse_json_list(cls, v: Any) -> Optional[List[str]]:
        if isinstance(v, str):
            try:
                parsed = json.loads(v)
                return parsed if isinstance(parsed, list) else None
            except Exception:
                return None
        return v

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────
# Submission Schemas
# ─────────────────────────────────────────────

class AssignmentSubmissionCreate(BaseModel):
    submission_type: Optional[str] = None
    submission_url: Optional[str] = None
    text_answer: Optional[str] = None
    remarks: Optional[str] = None


class AssignmentSubmissionDraft(BaseModel):
    """Partial save — only text_answer; keeps status=Draft"""
    text_answer: Optional[str] = None


class AssignmentSubmissionReview(BaseModel):
    """Reviewer action: approve, reject, or request revision"""
    status: str
    marks: Optional[int] = None
    feedback: Optional[str] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        allowed = ["Approved", "Rejected", "Needs Revision", "Under Review"]
        if v not in allowed:
            raise ValueError(f"status must be one of: {allowed}")
        return v


class InternSummary(BaseModel):
    id: UUID
    email: str
    full_name: Optional[str] = None

    class Config:
        from_attributes = True


class SubmissionCommentOut(BaseModel):
    id: UUID
    submission_id: UUID
    author_id: UUID
    parent_id: Optional[UUID] = None
    comment_text: str
    author: Optional[InternSummary] = None
    replies: List["SubmissionCommentOut"] = []
    created_at: datetime

    class Config:
        from_attributes = True

# Allow self-reference
SubmissionCommentOut.model_rebuild()


class AssignmentSubmissionOut(BaseModel):
    id: UUID
    assignment_id: UUID
    intern_id: UUID
    submission_type: Optional[str] = None
    submission_url: Optional[str] = None
    text_answer: Optional[str] = None
    remarks: Optional[str] = None
    submitted_at: Optional[datetime] = None
    reviewed_at: Optional[datetime] = None
    reviewer_id: Optional[UUID] = None
    marks: Optional[int] = None
    feedback: Optional[str] = None
    status: str
    attempt_number: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    intern: Optional[InternSummary] = None
    reviewer: Optional[InternSummary] = None
    comments: List[SubmissionCommentOut] = []

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────
# Comment Schemas
# ─────────────────────────────────────────────

class SubmissionCommentCreate(BaseModel):
    comment_text: str
    parent_id: Optional[UUID] = None


# ─────────────────────────────────────────────
# Dashboard & Analytics Schemas
# ─────────────────────────────────────────────

class ActivityDashboardStats(BaseModel):
    total_activities: int = 0
    pending_reviews: int = 0
    approved: int = 0
    rejected: int = 0
    needs_revision: int = 0
    # Intern-specific
    my_submitted: Optional[int] = None
    my_approved: Optional[int] = None
    my_pending: Optional[int] = None
    overall_progress_pct: Optional[float] = None
    ready_for_certificate: Optional[bool] = None
    modules_completed: Optional[int] = None
    total_modules: Optional[int] = None
    program_title: Optional[str] = None
    program_slug: Optional[str] = None


class ActivityAnalyticsOut(BaseModel):
    activity_id: str
    activity_title: str
    total_submissions: int
    approved_count: int
    rejected_count: int
    avg_marks: Optional[float] = None
    avg_review_time_hours: Optional[float] = None
    late_submission_count: int = 0
    submission_trend: List[dict] = []   # [{date, count}]
