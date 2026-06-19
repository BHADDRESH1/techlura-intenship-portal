from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import datetime
from schemas.program import ProgramOut
from schemas.user import UserOut

class CertificateBase(BaseModel):
    certificate_number: str
    verification_code: str
    file_url: Optional[str] = None
    user_id: UUID
    program_id: UUID

class CertificateCreate(BaseModel):
    user_id: UUID
    program_id: UUID

class CertificateOut(CertificateBase):
    id: UUID
    created_at: datetime
    user: Optional[UserOut] = None
    program: Optional[ProgramOut] = None

    class Config:
        from_attributes = True
        
class CertificatePublicVerify(BaseModel):
    certificate_number: str
    verification_code: str
    full_name: str
    program_title: str
    issue_date: datetime
