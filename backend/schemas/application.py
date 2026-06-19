from pydantic import BaseModel, EmailStr
from typing import Optional
from uuid import UUID
from datetime import datetime
from schemas.program import ProgramOut

class ApplicationBase(BaseModel):
    full_name: str
    email: EmailStr
    phone: Optional[str] = None
    college: Optional[str] = None
    branch: Optional[str] = None
    year: Optional[str] = None
    resume_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    skills: Optional[str] = None
    experience: Optional[str] = None
    preferred_duration: Optional[str] = None
    why_join: Optional[str] = None
    declaration: Optional[bool] = True
    program_id: UUID

class ApplicationCreate(ApplicationBase):
    pass

class ApplicationUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    college: Optional[str] = None
    branch: Optional[str] = None
    year: Optional[str] = None
    resume_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    portfolio_url: Optional[str] = None
    skills: Optional[str] = None
    experience: Optional[str] = None
    preferred_duration: Optional[str] = None
    why_join: Optional[str] = None
    declaration: Optional[bool] = None
    program_id: Optional[UUID] = None
    status: Optional[str] = None

class ApplicationStatusUpdate(BaseModel):
    status: str

class ApplicationOut(ApplicationBase):
    id: UUID
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    program: Optional[ProgramOut] = None

    class Config:
        from_attributes = True

class DashboardStats(BaseModel):
    total_applications: int
    under_review_applications: int
    selected_applications: int
    rejected_applications: int
    active_programs: int
