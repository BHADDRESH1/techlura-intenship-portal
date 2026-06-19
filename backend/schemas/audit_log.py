from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import datetime
from schemas.user import UserOut

class AuditLogBase(BaseModel):
    action: str
    ip_address: Optional[str] = None
    details: Optional[str] = None
    user_id: Optional[UUID] = None

class AuditLogCreate(AuditLogBase):
    pass

class AuditLogOut(AuditLogBase):
    id: UUID
    created_at: datetime
    user: Optional[UserOut] = None

    class Config:
        from_attributes = True
