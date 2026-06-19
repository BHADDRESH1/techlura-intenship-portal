from pydantic import BaseModel, field_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime
from schemas.user import UserOut

class InternshipBatchBase(BaseModel):
    program_id: UUID
    batch_name: str
    batch_code: str
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    max_interns: Optional[int] = 50
    batch_status: Optional[str] = "Draft"
    primary_mentor_id: Optional[UUID] = None
    secondary_mentor_id: Optional[UUID] = None

    @field_validator("batch_status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["Draft", "Open", "Closed", "Completed", "Archived"]:
            raise ValueError("Invalid batch status. Must be Draft, Open, Closed, Completed, or Archived.")
        return v

class InternshipBatchCreate(InternshipBatchBase):
    pass

class InternshipBatchUpdate(BaseModel):
    batch_name: Optional[str] = None
    batch_code: Optional[str] = None
    description: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    max_interns: Optional[int] = None
    batch_status: Optional[str] = None
    primary_mentor_id: Optional[UUID] = None
    secondary_mentor_id: Optional[UUID] = None

    @field_validator("batch_status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["Draft", "Open", "Closed", "Completed", "Archived"]:
            raise ValueError("Invalid batch status")
        return v

class InternshipBatchOut(InternshipBatchBase):
    id: UUID
    current_strength: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    primary_mentor: Optional[UserOut] = None
    secondary_mentor: Optional[UserOut] = None
    program_title: Optional[str] = None
    program_code: Optional[str] = None

    class Config:
        from_attributes = True

class BatchDashboardStats(BaseModel):
    total_batches: int
    open_batches: int
    completed_batches: int
    total_interns: int
    completed_interns: int
    ready_for_certificate: int
    average_progress: float
