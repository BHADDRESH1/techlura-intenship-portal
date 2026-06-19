import urllib.request
import json
import os
from typing import List, Tuple, Optional, Dict, Any
from uuid import UUID
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from repositories.user import user_repo
from repositories.audit_log import audit_log_repo
from models.user import User
from models.role import Role
from models.audit_log import AuditLog
from schemas.user import UserCreate, UserUpdate, UserImport
from core.security import get_password_hash
from core.config import settings
from core.exceptions import NotFoundException, TechluraException, UnauthorizedException

class UserService:
    @staticmethod
    async def log_audit(db: AsyncSession, action: str, details: str, user_id: Optional[UUID] = None):
        """Helper to write a record to audit_logs"""
        log = AuditLog(
            action=action,
            details=details,
            user_id=user_id
        )
        db.add(log)
        await db.flush()

    @staticmethod
    async def list_users(
        db: AsyncSession,
        *,
        page: int = 1,
        limit: int = 20,
        sort: str = "created_at",
        order: str = "desc",
        search: Optional[str] = None,
        role_id: Optional[UUID] = None,
        status: Optional[str] = None
    ) -> Tuple[List[User], int, int, int, int]:
        filters = {}
        if role_id:
            filters["role_id"] = role_id
        if status:
            filters["status"] = status
            
        search_fields = ["full_name", "email", "phone"]
        return await user_repo.get_multi_with_role(
            db,
            page=page,
            limit=limit,
            sort=sort,
            order=order,
            search=search,
            search_fields=search_fields,
            filters=filters
        )

    @staticmethod
    async def get_user(db: AsyncSession, user_id: UUID) -> User:
        user = await user_repo.get_with_role(db, user_id)
        if not user:
            raise NotFoundException("User not found")
        return user

    @staticmethod
    async def create_user(
        db: AsyncSession, *, user_in: UserCreate, current_user_id: UUID, current_user_email: str
    ) -> Dict[str, Any]:
        # 1. Check duplicate email
        existing_email = await user_repo.get_by_email(db, user_in.email)
        if existing_email:
            raise TechluraException("A user with this email already exists")
            
        # 2. Check duplicate phone
        if user_in.phone:
            stmt = select(User).where(User.phone == user_in.phone).where(User.deleted_at.is_(None))
            res = await db.execute(stmt)
            existing_phone = res.scalar_one_or_none()
            if existing_phone:
                raise TechluraException("A user with this phone number already exists")

        # 3. Create user in Supabase Auth via Admin API
        supabase_id = None
        password_link = None
        
        if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY and not os.environ.get("TESTING"):
            url = f"{settings.SUPABASE_URL}/auth/v1/admin/users"
            headers = {
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": "application/json"
            }
            body = {
                "email": user_in.email,
                "password": user_in.password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": user_in.full_name or ""
                }
            }
            req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
            try:
                with urllib.request.urlopen(req) as response:
                    res_data = json.loads(response.read().decode())
                    supabase_id = res_data.get("id")
            except Exception as e:
                # If Supabase request fails, raise or log
                print(f"Supabase Admin API call failed: {e}")
                raise TechluraException(f"Failed to create user in Supabase Auth: {e}")
        else:
            # Fallback for local testing without Supabase credentials
            import uuid
            supabase_id = f"local-mock-{uuid.uuid4()}"

        # 4. Save user in local DB
        hashed_pw = get_password_hash(user_in.password)
        db_obj = User(
            email=user_in.email,
            hashed_password=hashed_pw,
            full_name=user_in.full_name,
            phone=user_in.phone,
            role_id=user_in.role_id,
            supabase_id=supabase_id,
            is_active=user_in.is_active if user_in.is_active is not None else True,
            status=user_in.status or "active",
            department=user_in.department,
            designation=user_in.designation,
            profile_image_url=user_in.profile_image_url,
            created_by=current_user_email,
            updated_by=current_user_email
        )
        db.add(db_obj)
        await db.flush()
        await db.refresh(db_obj)

        # 5. Log audit trail
        await UserService.log_audit(
            db, 
            action="CREATE_USER", 
            details=f"Created user {db_obj.email} with role_id {db_obj.role_id} and supabase_id {supabase_id}",
            user_id=current_user_id
        )

        # 6. Generate Password setup / Welcome details
        # As SMTP is placeholder, we supply a setup copy link for the admin UI
        password_link = f"https://techlura.com/setup-password?email={user_in.email}"
        
        # Reload user with role preloaded
        user_with_role = await user_repo.get_with_role(db, db_obj.id)
        
        return {
            "user": user_with_role,
            "password_setup_link": password_link
        }

    @staticmethod
    async def update_user(
        db: AsyncSession, *, user_id: UUID, user_in: UserUpdate, current_user_id: UUID, current_user_email: str
    ) -> User:
        user = await user_repo.get(db, user_id)
        if not user:
            raise NotFoundException("User not found")

        # Validate duplicate email if email changes
        if user_in.email and user_in.email != user.email:
            existing = await user_repo.get_by_email(db, user_in.email)
            if existing:
                raise TechluraException("A user with this email already exists")

        # Validate duplicate phone if phone changes
        if user_in.phone and user_in.phone != user.phone:
            stmt = select(User).where(User.phone == user_in.phone).where(User.deleted_at.is_(None))
            res = await db.execute(stmt)
            existing_phone = res.scalar_one_or_none()
            if existing_phone:
                raise TechluraException("A user with this phone number already exists")

        # If password changes, update hashed password
        update_dict = user_in.model_dump(exclude_unset=True)
        if "password" in update_dict and update_dict["password"]:
            update_dict["hashed_password"] = get_password_hash(update_dict.pop("password"))
            update_dict["last_password_change"] = datetime.now()

        # Update status logic (Map status strings to is_active)
        if "status" in update_dict and update_dict["status"]:
            status_val = update_dict["status"]
            update_dict["is_active"] = (status_val == "active")

        # If updating Supabase Auth metadata
        if (user_in.email or user_in.full_name) and user.supabase_id and settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY and not os.environ.get("TESTING"):
            url = f"{settings.SUPABASE_URL}/auth/v1/admin/users/{user.supabase_id}"
            headers = {
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": "application/json"
            }
            body = {}
            if user_in.email:
                body["email"] = user_in.email
            if user_in.full_name:
                body["user_metadata"] = {"full_name": user_in.full_name}
                
            req = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"), headers=headers, method="PUT")
            try:
                with urllib.request.urlopen(req) as response:
                    pass
            except Exception as e:
                print(f"Supabase Admin update failed: {e}")

        # Update Postgres fields
        updated_user = await user_repo.update(db, db_obj=user, obj_in=update_dict, updated_by=current_user_email)

        # Log audit
        await UserService.log_audit(
            db,
            action="UPDATE_USER",
            details=f"Updated details for user {updated_user.email}. Keys changed: {list(update_dict.keys())}",
            user_id=current_user_id
        )

        return await user_repo.get_with_role(db, updated_user.id)

    @staticmethod
    async def delete_user(db: AsyncSession, *, user_id: UUID, current_user_id: UUID, current_user_email: str) -> User:
        user = await user_repo.get(db, user_id)
        if not user:
            raise NotFoundException("User not found")

        # Delete Supabase user
        if user.supabase_id and settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY and not os.environ.get("TESTING"):
            url = f"{settings.SUPABASE_URL}/auth/v1/admin/users/{user.supabase_id}"
            headers = {
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY
            }
            req = urllib.request.Request(url, headers=headers, method="DELETE")
            try:
                with urllib.request.urlopen(req) as response:
                    pass
            except Exception as e:
                print(f"Supabase Admin delete failed: {e}")

        # Soft delete in local DB
        deleted_user = await user_repo.remove(db, id=user_id, deleted_by=current_user_email, soft=True)

        # Log audit
        await UserService.log_audit(
            db,
            action="DELETE_USER",
            details=f"Soft deleted user profile {deleted_user.email}",
            user_id=current_user_id
        )

        return deleted_user

    @staticmethod
    async def reset_password(db: AsyncSession, *, user_id: UUID, current_user_id: UUID, current_user_email: str) -> Dict[str, Any]:
        user = await user_repo.get(db, user_id)
        if not user:
            raise NotFoundException("User not found")

        reset_link = f"https://techlura.com/reset-password?email={user.email}"
        
        # Trigger Gotrue password reset endpoint if credentials exist
        if user.supabase_id and settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY and not os.environ.get("TESTING"):
            url = f"{settings.SUPABASE_URL}/auth/v1/admin/users/{user.supabase_id}"
            headers = {
                "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                "Content-Type": "application/json"
            }
            # Gotrue supports updating password or forcing confirmation/reset via generate_link
            # Let's generate a reset password magic link:
            link_url = f"{settings.SUPABASE_URL}/auth/v1/admin/generate_link"
            body = {
                "type": "recovery",
                "email": user.email
            }
            req = urllib.request.Request(link_url, data=json.dumps(body).encode("utf-8"), headers=headers, method="POST")
            try:
                with urllib.request.urlopen(req) as response:
                    res_data = json.loads(response.read().decode())
                    reset_link = res_data.get("action_link", reset_link)
            except Exception as e:
                print(f"Supabase reset link generation failed: {e}")

        # Log audit
        await UserService.log_audit(
            db,
            action="RESET_PASSWORD",
            details=f"Generated password reset link for user {user.email}",
            user_id=current_user_id
        )

        return {
            "email": user.email,
            "reset_link": reset_link
        }

    @staticmethod
    async def get_user_stats(db: AsyncSession) -> Dict[str, Any]:
        # 1. Total users
        total_stmt = select(func.count(User.id)).where(User.deleted_at.is_(None))
        total_res = await db.execute(total_stmt)
        total = total_res.scalar() or 0

        # 2. Roles breakdown
        role_stmt = (
            select(Role.name, func.count(User.id))
            .join(User, User.role_id == Role.id)
            .where(User.deleted_at.is_(None))
            .group_by(Role.name)
        )
        role_res = await db.execute(role_stmt)
        role_counts = {row[0]: row[1] for row in role_res.all()}

        # 3. Statuses breakdown
        status_stmt = (
            select(User.status, func.count(User.id))
            .where(User.deleted_at.is_(None))
            .group_by(User.status)
        )
        status_res = await db.execute(status_stmt)
        status_counts = {row[0]: row[1] for row in status_res.all()}

        return {
            "total_users": total,
            "super_admins": role_counts.get("super_admin", 0),
            "admins": role_counts.get("admin", 0),
            "hr": role_counts.get("hr", 0),
            "mentors": role_counts.get("mentor", 0),
            "interns": role_counts.get("intern", 0),
            "active_users": status_counts.get("active", 0),
            "inactive_users": status_counts.get("inactive", 0) + status_counts.get("suspended", 0)
        }

    @staticmethod
    async def list_supabase_users(db: AsyncSession) -> List[Dict[str, Any]]:
        # Fetch users from Supabase Auth
        supabase_users = []
        if os.environ.get("TESTING"):
            import uuid
            # Generate a random suffix to make mock users dynamic per call
            rand_suffix = uuid.uuid4().hex[:6]
            supabase_users = [
                {
                    "id": f"mock-supabase-uid-111-{rand_suffix}",
                    "email": f"imported_test_1_{rand_suffix}@techlura.com",
                    "user_metadata": {
                        "full_name": "Mock Supabase User One",
                        "avatar_url": "https://supabase.co/storage/v1/object/public/profile-images/mock1.png"
                    }
                },
                {
                    "id": f"mock-supabase-uid-222-{rand_suffix}",
                    "email": f"imported_test_2_{rand_suffix}@techlura.com",
                    "user_metadata": {
                        "full_name": "Mock Supabase User Two"
                    }
                },
                {
                    "id": "mock-supabase-uid-admin",
                    "email": "admin@techlura.com", # already exists in local DB
                    "user_metadata": {
                        "full_name": "Techlura Admin"
                    }
                }
            ]
        else:
            if settings.SUPABASE_URL and settings.SUPABASE_SERVICE_ROLE_KEY:
                url = f"{settings.SUPABASE_URL}/auth/v1/admin/users"
                headers = {
                    "Authorization": f"Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}",
                    "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                    "Content-Type": "application/json"
                }
                req = urllib.request.Request(url, headers=headers, method="GET")
                try:
                    with urllib.request.urlopen(req) as response:
                        res_data = json.loads(response.read().decode())
                        supabase_users = res_data.get("users", [])
                except Exception as e:
                    print(f"Supabase Admin list users failed: {e}")
                    raise TechluraException(f"Failed to fetch users from Supabase Auth: {e}")

        # Fetch all existing non-deleted local users (by email and supabase_id)
        local_users_stmt = select(User.email, User.supabase_id).where(User.deleted_at.is_(None))
        local_res = await db.execute(local_users_stmt)
        existing_pairs = local_res.all()
        existing_emails = {email for email, _ in existing_pairs if email}
        existing_ids = {sub_id for _, sub_id in existing_pairs if sub_id}

        unlinked_users = []
        for su in supabase_users:
            su_id = su.get("id")
            su_email = su.get("email")
            
            # Check duplicate protection using both email and supabase_id
            if su_email in existing_emails or su_id in existing_ids:
                continue

            metadata = su.get("user_metadata") or {}
            full_name = metadata.get("full_name") or metadata.get("name") or ""
            avatar_url = metadata.get("avatar_url") or metadata.get("profile_image_url") or ""
            
            unlinked_users.append({
                "id": su_id,
                "email": su_email,
                "full_name": full_name,
                "avatar_url": avatar_url
            })
            
        return unlinked_users

    @staticmethod
    async def import_user(
        db: AsyncSession, *, import_in: UserImport, current_user_id: UUID, current_user_email: str
    ) -> User:
        # 1. Duplicate Protection using both email and supabase_id
        # Check by email
        existing_email = await user_repo.get_by_email(db, import_in.email)
        if existing_email:
            raise TechluraException("A local user with this email address already exists")
            
        # Check by supabase_id
        stmt = select(User).where(User.supabase_id == import_in.supabase_id).where(User.deleted_at.is_(None))
        res = await db.execute(stmt)
        existing_sub = res.scalar_one_or_none()
        if existing_sub:
            raise TechluraException("A local user linked to this Supabase ID already exists")

        # Check by phone if provided
        if import_in.phone:
            stmt = select(User).where(User.phone == import_in.phone).where(User.deleted_at.is_(None))
            res = await db.execute(stmt)
            existing_phone = res.scalar_one_or_none()
            if existing_phone:
                raise TechluraException("A user with this phone number already exists")

        # 2. Validate role_id exists
        role_stmt = select(Role).where(Role.id == import_in.role_id)
        role_res = await db.execute(role_stmt)
        role_obj = role_res.scalar_one_or_none()
        if not role_obj:
            raise TechluraException("The selected role does not exist")

        # 3. Create only local database record
        # Set a random placeholder for hashed_password since auth is external
        import uuid
        placeholder_pw = get_password_hash(f"imported-{uuid.uuid4()}")
        
        db_obj = User(
            email=import_in.email,
            hashed_password=placeholder_pw,
            full_name=import_in.full_name,
            phone=import_in.phone,
            role_id=import_in.role_id,
            supabase_id=import_in.supabase_id,
            is_active=(import_in.status == "active"),
            status=import_in.status or "active",
            department=import_in.department,
            designation=import_in.designation,
            profile_image_url=import_in.profile_image_url,
            created_by=current_user_email,
            updated_by=current_user_email
        )
        db.add(db_obj)
        await db.flush()
        await db.refresh(db_obj)

        # 4. Log the audit trail with Imported By, Imported At, Previous/New states
        previous_state = "Not Linked / Supabase Auth Only"
        new_state = f"Linked with Role: {role_obj.name}, Status: {db_obj.status}"
        
        details = (
            f"Imported user {db_obj.email} (Supabase ID: {db_obj.supabase_id}). "
            f"Imported By: {current_user_email}. "
            f"Previous State: {previous_state}. "
            f"New State: {new_state}."
        )
        await UserService.log_audit(
            db, 
            action="IMPORT_USER", 
            details=details,
            user_id=current_user_id
        )

        # Reload user with role preloaded
        return await user_repo.get_with_role(db, db_obj.id)
