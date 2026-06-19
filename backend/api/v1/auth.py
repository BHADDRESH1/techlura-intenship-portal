from fastapi import APIRouter, Depends, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Any

from api.deps import get_db
from services.auth import AuthService
from schemas.common import APIResponse
from schemas.user import Token

router = APIRouter()

@router.post("/login/access-token", response_model=APIResponse[Token])
async def login_access_token(
    db: AsyncSession = Depends(get_db),
    form_data: OAuth2PasswordRequestForm = Depends()
) -> Any:
    """
    OAuth2 compatible login endpoint. Returns a wrapped APIResponse with access token.
    """
    user = await AuthService.authenticate_user(
        db, email=form_data.username, password=form_data.password
    )
    token_data = AuthService.create_session_token(user.email)
    return {
        "success": True,
        "message": "Login successful",
        "data": token_data
    }
