import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.v1 import (
    auth, users, programs, applications, attendance, tasks, verify, modules,
    module_assignments, internship_batches, intern_enrollments
)
from core.exceptions import setup_exception_handlers
from core.config import settings

# ---------------------------------------------------------------------------
# Logging configuration
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# FastAPI application
# ---------------------------------------------------------------------------
app = FastAPI(
    title="TECHLURA Internship Management Portal API",
    description="API for managing internships at TECHLURA",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# ---------------------------------------------------------------------------
# Global Exception Handlers
# ---------------------------------------------------------------------------
setup_exception_handlers(app)

# ---------------------------------------------------------------------------
# CORS – use configured origins, never wildcard in production
# ---------------------------------------------------------------------------
origins = settings.allowed_origins_list
if not origins:
    # Absolute fallback – should never happen but prevents misconfiguration
    origins = ["http://localhost:3000"]

logger.info(f"CORS allowed origins: {origins}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Routers
# ---------------------------------------------------------------------------
app.include_router(auth.router, prefix="/api/v1", tags=["auth"])
app.include_router(users.router, prefix="/api/v1/users", tags=["users"])
app.include_router(programs.router, prefix="/api/v1/programs", tags=["programs"])
app.include_router(modules.router, prefix="/api/v1/modules", tags=["modules"])
app.include_router(applications.router, prefix="/api/v1/applications", tags=["applications"])
app.include_router(attendance.router, prefix="/api/v1/attendance", tags=["attendance"])
app.include_router(tasks.router, prefix="/api/v1/tasks", tags=["tasks"])
app.include_router(verify.router, prefix="/api/v1/verify", tags=["verify"])
app.include_router(module_assignments.router, prefix="/api/v1/assignments", tags=["learning-activities"])
app.include_router(internship_batches.router, prefix="/api/v1/batches", tags=["batches"])
app.include_router(intern_enrollments.router, prefix="/api/v1/enrollments", tags=["enrollments"])


# ---------------------------------------------------------------------------
# Root route – returns service info instead of 404
# ---------------------------------------------------------------------------
@app.get("/", include_in_schema=False)
async def root():
    return {
        "service": "TECHLURA Internship Management Portal API",
        "status": "running",
        "environment": settings.ENVIRONMENT,
        "health": "/api/v1/health",
        "docs": "/api/docs",
    }


# ---------------------------------------------------------------------------
# Health check endpoint
# ---------------------------------------------------------------------------
@app.get("/api/v1/health", tags=["health"])
async def health_check():
    return {
        "success": True,
        "message": "API server is healthy",
        "data": {"status": "ok", "environment": settings.ENVIRONMENT},
    }


# ---------------------------------------------------------------------------
# TEMPORARY: Admin password reset endpoint
# DEVELOPMENT / STAGING ONLY – disabled in production.
# ⚠️  DELETE THIS ENDPOINT after first use in each environment.
# Usage: GET /api/v1/reset-admin-password
# Resets admin@techlura.com password to: Admin@123
# ---------------------------------------------------------------------------
if not settings.is_production:
    from fastapi import Depends
    from sqlalchemy.ext.asyncio import AsyncSession
    from sqlalchemy import select
    from core.db.session import get_db
    from core.security import get_password_hash
    from models.user import User

    @app.get(
        "/api/v1/reset-admin-password",
        tags=["dev-tools"],
        summary="[DEV ONLY] Reset admin@techlura.com password to Admin@123",
        description=(
            "⚠️ DEVELOPMENT/STAGING ONLY. This endpoint is disabled in production. "
            "Call it once to recover admin access, then remove it from the codebase."
        ),
    )
    async def reset_admin_password(db: AsyncSession = Depends(get_db)):
        """
        Temporary development-only endpoint.
        Finds admin@techlura.com and resets password to Admin@123.
        DISABLED in production (ENVIRONMENT=production).
        """
        target_email = "admin@techlura.com"
        new_password = "Admin@123"

        stmt = select(User).where(User.email == target_email)
        result = await db.execute(stmt)
        user = result.scalar_one_or_none()

        if not user:
            return {
                "success": False,
                "message": f"User {target_email} not found. Seed the database first.",
            }

        user.hashed_password = get_password_hash(new_password)
        db.add(user)
        await db.commit()

        logger.warning(
            f"[DEV] Admin password for {target_email} was reset via /api/v1/reset-admin-password"
        )

        return {
            "success": True,
            "message": f"Password for {target_email} reset to Admin@123. "
                       "⚠️ Delete this endpoint from main.py immediately after use.",
        }
