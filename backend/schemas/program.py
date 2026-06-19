from pydantic import BaseModel, field_validator
from typing import Optional, List
from uuid import UUID
from datetime import datetime

# Forward references / imports
from schemas.user import UserOut

class ProgramModuleBase(BaseModel):
    module_title: str
    module_description: Optional[str] = None
    module_order: Optional[int] = 0
    estimated_duration: Optional[str] = None

class ProgramModuleCreate(ProgramModuleBase):
    pass

class ProgramModuleUpdate(BaseModel):
    module_title: Optional[str] = None
    module_description: Optional[str] = None
    module_order: Optional[int] = None
    estimated_duration: Optional[str] = None

class ProgramModuleOut(ProgramModuleBase):
    id: UUID
    program_id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class ProgramBase(BaseModel):
    title: str
    short_description: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None
    category: Optional[str] = None
    mode: Optional[str] = "Online"
    price: Optional[float] = 0.0
    eligibility: Optional[str] = None
    skills_required: Optional[str] = None
    required_skills: Optional[str] = None
    skills_learned: Optional[str] = None
    outcome: Optional[str] = None
    learning_outcomes: Optional[str] = None
    projects_included: Optional[str] = None
    certificate_included: Optional[bool] = True
    offer_letter_included: Optional[bool] = True
    certificates_issued: Optional[int] = 0
    maximum_seats: Optional[int] = 50
    status: Optional[str] = "Draft"
    
    # Application settings
    opening_date: Optional[datetime] = None
    closing_date: Optional[datetime] = None
    max_applications: Optional[int] = None
    auto_close_seats: Optional[bool] = True
    allow_waitlist: Optional[bool] = False

    # SEO Metadata
    slug: Optional[str] = None
    meta_title: Optional[str] = None
    meta_description: Optional[str] = None

    # Upload URLs
    thumbnail_url: Optional[str] = None
    brochure_url: Optional[str] = None

    # Mentor Assignments
    primary_mentor_id: Optional[UUID] = None
    secondary_mentor_id: Optional[UUID] = None

class ProgramCreate(ProgramBase):
    modules: Optional[List[ProgramModuleCreate]] = None

class ProgramUpdate(BaseModel):
    title: Optional[str] = None
    short_description: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None
    category: Optional[str] = None
    mode: Optional[str] = None
    price: Optional[float] = None
    eligibility: Optional[str] = None
    skills_required: Optional[str] = None
    required_skills: Optional[str] = None
    skills_learned: Optional[str] = None
    outcome: Optional[str] = None
    learning_outcomes: Optional[str] = None
    projects_included: Optional[str] = None
    certificate_included: Optional[bool] = None
    offer_letter_included: Optional[bool] = None
    certificates_issued: Optional[int] = None
    maximum_seats: Optional[int] = None
    status: Optional[str] = None
    
    # Application settings
    opening_date: Optional[datetime] = None
    closing_date: Optional[datetime] = None
    max_applications: Optional[int] = None
    auto_close_seats: Optional[bool] = None
    allow_waitlist: Optional[bool] = None

    # SEO Metadata
    slug: Optional[str] = None
    meta_title: Optional[str] = None
    meta_description: Optional[str] = None

    # Upload URLs
    thumbnail_url: Optional[str] = None
    brochure_url: Optional[str] = None

    # Mentor Assignments
    primary_mentor_id: Optional[UUID] = None
    secondary_mentor_id: Optional[UUID] = None
    
    modules: Optional[List[ProgramModuleCreate]] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["Draft", "Published", "Applications Open", "Applications Closed", "Ongoing", "Completed", "Archived"]:
            raise ValueError("Invalid program status")
        return v

class ProgramOut(ProgramBase):
    id: UUID
    code: str
    slug: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    primary_mentor: Optional[UserOut] = None
    secondary_mentor: Optional[UserOut] = None
    modules: List[ProgramModuleOut] = []

    class Config:
        from_attributes = True
