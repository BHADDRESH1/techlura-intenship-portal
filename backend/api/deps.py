from typing import AsyncGenerator
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from core.config import settings
from core.db.session import get_db
from models.user import User
from schemas.user import TokenData

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/api/v1/login/access-token"
)

async def get_current_user(
    db: AsyncSession = Depends(get_db),
    token: str = Depends(oauth2_scheme)
) -> User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
        token_data = TokenData(username=username)
    except JWTError:
        raise credentials_exception
    
    # Eagerly load User.role relationship
    stmt = select(User).options(selectinload(User.role)).where(User.email == token_data.username)
    res = await db.execute(stmt)
    user = res.scalar_one_or_none()
    
    if user is None:
        raise credentials_exception
    return user


async def get_current_active_user(
    current_user: User = Depends(get_current_user)
) -> User:
    if not current_user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    return current_user

async def get_current_active_superuser(
    current_user: User = Depends(get_current_active_user)
) -> User:
    if not current_user.is_superuser:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="The user doesn't have enough privileges"
        )
    return current_user

async def get_current_admin_or_hr(
    current_user: User = Depends(get_current_active_user)
) -> User:
    role_name = current_user.role.name if current_user.role else None
    if not current_user.is_superuser and role_name not in ["admin", "super_admin", "hr"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires administrative privileges"
        )
    return current_user

async def get_current_mentor(
    current_user: User = Depends(get_current_active_user)
) -> User:
    role_name = current_user.role.name if current_user.role else None
    if not current_user.is_superuser and role_name not in ["mentor", "admin", "super_admin"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires mentor privileges"
        )
    return current_user

async def get_current_intern(
    current_user: User = Depends(get_current_active_user)
) -> User:
    role_name = current_user.role.name if current_user.role else None
    if role_name != "intern":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Requires intern profile access"
        )
    return current_user


oauth2_scheme_optional = OAuth2PasswordBearer(
    tokenUrl="/api/v1/login/access-token",
    auto_error=False
)

from typing import Optional

async def get_current_user_optional(
    db: AsyncSession = Depends(get_db),
    token: Optional[str] = Depends(oauth2_scheme_optional)
) -> Optional[User]:
    if not token:
        return None
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM]
        )
        username: str = payload.get("sub")
        if username is None:
            return None
    except JWTError:
        return None
    
    stmt = select(User).options(selectinload(User.role)).where(User.email == username)
    res = await db.execute(stmt)
    return res.scalar_one_or_none()


