from sqlalchemy.ext.asyncio import AsyncSession
from typing import Optional
from jose import jwt, JWTError

from core.security import verify_password, create_access_token
from core.config import settings
from core.exceptions import UnauthorizedException, TechluraException
from repositories.user import user_repo
from models.user import User

class AuthService:
    @staticmethod
    async def authenticate_user(db: AsyncSession, email: str, password: str) -> User:
        """Authenticate user against email and password"""
        user = await user_repo.get_by_email(db, email)
        if not user:
            raise UnauthorizedException("Incorrect email or password")
            
        if not verify_password(password, user.hashed_password):
            raise UnauthorizedException("Incorrect email or password")
            
        if not user.is_active:
            raise TechluraException("User account is deactivated")
            
        return user

    @staticmethod
    async def authenticate_via_supabase(db: AsyncSession, supabase_id: str, email: str) -> User:
        """Authenticate / sync user credentials via Supabase ID"""
        user = await user_repo.get_by_supabase_id(db, supabase_id)
        if not user:
            # Sync user automatically if email matches
            user = await user_repo.get_by_email(db, email)
            if user:
                user.supabase_id = supabase_id
                db.add(user)
                await db.flush()
            else:
                raise UnauthorizedException("User not registered in Techlura Portal")
        
        if not user.is_active:
            raise TechluraException("User account is deactivated")
            
        return user

    @staticmethod
    def create_session_token(user_email: str) -> dict:
        """Returns JWT access token"""
        token = create_access_token(subject=user_email)
        return {
            "access_token": token,
            "token_type": "bearer"
        }
