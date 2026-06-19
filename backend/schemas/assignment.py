from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import datetime
from schemas.task import TaskOut
from schemas.user import UserOut

class AssignmentBase(BaseModel):
    submission_url: str
    grade: Optional[str] = None
    feedback: Optional[str] = None
    status: Optional[str] = "Submitted"
    task_id: UUID
    user_id: UUID

class AssignmentCreate(BaseModel):
    submission_url: str
    task_id: UUID

class AssignmentGradeUpdate(BaseModel):
    grade: str
    feedback: Optional[str] = None

class AssignmentOut(AssignmentBase):
    id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None
    task: Optional[TaskOut] = None
    user: Optional[UserOut] = None

    class Config:
        from_attributes = True
