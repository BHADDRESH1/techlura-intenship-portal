from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Any

from api.deps import get_db
from repositories.certificate import certificate_repo
from schemas.common import APIResponse
from schemas.certificate import CertificatePublicVerify

router = APIRouter()

@router.get("/{verification_code}", response_model=APIResponse[CertificatePublicVerify])
async def verify_certificate(
    verification_code: str,
    db: AsyncSession = Depends(get_db)
) -> Any:
    """
    Public endpoint to verify Certificate authenticity using verification code.
    No login required.
    """
    cert = await certificate_repo.get_by_code(db, verification_code)
    if not cert:
        # Check by certificate number as a backup option
        cert = await certificate_repo.get_by_number(db, verification_code)
        
    if not cert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Certificate record not found. Authentic certificates contain valid QR metadata."
        )
        
    return {
        "success": True,
        "message": "Certificate verified successfully",
        "data": {
            "certificate_number": cert.certificate_number,
            "verification_code": cert.verification_code,
            "full_name": cert.user.full_name or "Intern Graduate",
            "program_title": cert.program.title,
            "issue_date": cert.created_at
        }
    }
