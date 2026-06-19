from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import datetime
from schemas.application import ApplicationOut
from schemas.user import UserOut

class InterviewBase(BaseModel):
    scheduled_at: datetime
    meeting_link: Optional[str] = None
    feedback: Optional[str] = None
    status: Optional[str] = "Scheduled"
    application_id: UUID
    interviewer_id: Optional[UUID] = None

class InterviewCreate(BaseModel):
    scheduled_at: datetime
    meeting_link: Optional[str] = None
    application_id: UUID
    interviewer_id: Optional[UUID] = None

class InterviewUpdate(BaseModel):
    scheduled_at: Optional[datetime] = None
    meeting_link: Optional[str] = None
    feedback: Optional[str] = None
    status: Optional[str] = None
    interviewer_id: Optional[UUID] = None

class InterviewOut(InterviewBase):
    id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None
    application: Optional[ApplicationOut] = None
    interviewer: Optional[UserOut] = None

    class Config:
        from_attributes = True
