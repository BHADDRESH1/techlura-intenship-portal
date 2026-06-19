from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime

# --- Token Schemas ---
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None


# --- Role Schemas ---
class RoleBase(BaseModel):
    name: str
    description: Optional[str] = None

class RoleOut(RoleBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# --- User Schemas ---
class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = True
    is_superuser: Optional[bool] = False
    role_id: Optional[int] = None

class UserCreate(UserBase):
    password: str

class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    full_name: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None
    role_id: Optional[int] = None
    first_login_password_change: Optional[bool] = None

class UserOut(UserBase):
    id: int
    first_login_password_change: bool
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Program Schemas ---
class ProgramBase(BaseModel):
    title: str
    description: Optional[str] = None
    duration: Optional[str] = None
    category: Optional[str] = None
    price: Optional[float] = 0.0
    eligibility: Optional[str] = None
    skills_required: Optional[str] = None
    outcome: Optional[str] = None
    projects_included: Optional[str] = None
    certificate_included: Optional[bool] = True
    offer_letter_included: Optional[bool] = True
    maximum_seats: Optional[int] = 50
    status: Optional[str] = "active"

class ProgramCreate(ProgramBase):
    pass

class ProgramUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    duration: Optional[str] = None
    category: Optional[str] = None
    price: Optional[float] = None
    eligibility: Optional[str] = None
    skills_required: Optional[str] = None
    outcome: Optional[str] = None
    projects_included: Optional[str] = None
    certificate_included: Optional[bool] = None
    offer_letter_included: Optional[bool] = None
    maximum_seats: Optional[int] = None
    status: Optional[str] = None

class ProgramOut(ProgramBase):
    id: int
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# --- Application Schemas ---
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
    program_id: int

class ApplicationCreate(ApplicationBase):
    pass

class ApplicationStatusUpdate(BaseModel):
    status: str

class ApplicationOut(ApplicationBase):
    id: int
    status: str
    created_at: datetime
    updated_at: Optional[datetime] = None
    program: Optional[ProgramOut] = None

    class Config:
        from_attributes = True


# --- Dashboard Statistics Schema ---
class DashboardStats(BaseModel):
    total_applications: int
    under_review_applications: int
    selected_applications: int
    rejected_applications: int
    active_programs: int
