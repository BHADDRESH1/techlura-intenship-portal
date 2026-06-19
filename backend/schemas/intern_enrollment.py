import json
from pydantic import BaseModel, field_validator, model_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime
from schemas.user import UserOut

class InternEnrollmentBase(BaseModel):
    batch_id: UUID
    intern_id: UUID
    enrollment_status: Optional[str] = "Active"
    joined_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    current_module_id: Optional[UUID] = None
    certificate_eligibility: Optional[bool] = False
    progress_percentage: Optional[float] = 0.0
    mentor_id: Optional[UUID] = None

    @field_validator("enrollment_status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["Invited", "Active", "Completed", "Dropped", "Suspended"]:
            raise ValueError("Invalid enrollment status. Must be Invited, Active, Completed, Dropped, or Suspended.")
        return v

class InternEnrollmentCreate(InternEnrollmentBase):
    override_capacity: Optional[bool] = False


class InternEnrollmentUpdate(BaseModel):
    batch_id: Optional[UUID] = None
    enrollment_status: Optional[str] = None
    joined_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    current_module_id: Optional[UUID] = None
    completed_modules: Optional[List[UUID]] = None
    completed_activities: Optional[List[UUID]] = None
    certificate_eligibility: Optional[bool] = None
    progress_percentage: Optional[float] = None
    mentor_id: Optional[UUID] = None

    @field_validator("enrollment_status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["Invited", "Active", "Completed", "Dropped", "Suspended"]:
            raise ValueError("Invalid enrollment status")
        return v

class InternEnrollmentOut(InternEnrollmentBase):
    id: UUID
    completed_modules: List[UUID] = []
    completed_activities: List[UUID] = []
    created_at: datetime
    updated_at: Optional[datetime] = None
    
    # Nested relations
    intern: Optional[UserOut] = None
    mentor: Optional[UserOut] = None
    batch_name: Optional[str] = None
    batch_code: Optional[str] = None
    program_title: Optional[str] = None
    program_id: Optional[UUID] = None

    @field_validator("completed_modules", mode="before")
    @classmethod
    def parse_completed_modules(cls, v):
        if isinstance(v, str):
            try:
                return json.loads(v)
            except Exception:
                return []
        return v or []

    @field_validator("completed_activities", mode="before")
    @classmethod
    def parse_completed_activities(cls, v):
        if isinstance(v, str):
            try:
                return json.loads(v)
            except Exception:
                return []
        return v or []

    class Config:
        from_attributes = True

class BulkEnrollmentRequest(BaseModel):
    batch_id: UUID
    intern_ids: List[UUID]

class CSVEnrollmentResponse(BaseModel):
    total_imported: int
    enrolled_count: int
    failed_records: List[dict]
