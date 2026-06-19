from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import date, datetime
from schemas.program import ProgramOut

class TaskBase(BaseModel):
    title: str
    description: Optional[str] = None
    due_date: date
    status: Optional[str] = "active"
    program_id: UUID

class TaskCreate(TaskBase):
    pass

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    due_date: Optional[date] = None
    status: Optional[str] = None
    program_id: Optional[UUID] = None

class TaskOut(TaskBase):
    id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None
    program: Optional[ProgramOut] = None

    class Config:
        from_attributes = True
