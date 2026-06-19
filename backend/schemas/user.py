from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional
from uuid import UUID
from datetime import datetime

class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = True
    is_superuser: Optional[bool] = False
    role_id: Optional[UUID] = None
    supabase_id: Optional[str] = None
    profile_image_url: Optional[str] = None
    
    # Department & Designation
    department: Optional[str] = None
    designation: Optional[str] = None
    
    # Status (active, inactive, suspended)
    status: Optional[str] = "active"

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["active", "inactive", "suspended"]:
            raise ValueError("status must be active, inactive, or suspended")
        return v

class UserCreate(UserBase):
    password: str

class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    password: Optional[str] = None
    full_name: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None
    role_id: Optional[UUID] = None
    supabase_id: Optional[str] = None
    profile_image_url: Optional[str] = None
    first_login_password_change: Optional[bool] = None
    
    department: Optional[str] = None
    designation: Optional[str] = None
    status: Optional[str] = None
    
    last_login: Optional[datetime] = None
    last_logout: Optional[datetime] = None
    last_password_change: Optional[datetime] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["active", "inactive", "suspended"]:
            raise ValueError("status must be active, inactive, or suspended")
        return v

from schemas.role import RoleOut

class UserOut(UserBase):
    id: UUID
    first_login_password_change: bool
    created_at: datetime
    updated_at: Optional[datetime] = None
    role: Optional[RoleOut] = None
    
    last_login: Optional[datetime] = None
    last_logout: Optional[datetime] = None
    last_password_change: Optional[datetime] = None

    class Config:
        from_attributes = True
        
class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None

class UserImport(BaseModel):
    supabase_id: str
    email: EmailStr
    full_name: Optional[str] = None
    phone: Optional[str] = None
    role_id: UUID
    department: Optional[str] = None
    designation: Optional[str] = None
    status: Optional[str] = "active"
    profile_image_url: Optional[str] = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["active", "inactive", "suspended"]:
            raise ValueError("status must be active, inactive, or suspended")
        return v

class SupabaseUserOut(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
