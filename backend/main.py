from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.v1 import (
    auth, users, programs, applications, attendance, tasks, verify, modules,
    module_assignments, internship_batches, intern_enrollments
)
from core.exceptions import setup_exception_handlers

app = FastAPI(
    title="TECHLURA Internship Management Portal API",
    description="API for managing internships at TECHLURA",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

# Global Exception Handlers Middleware
setup_exception_handlers(app)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Update for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Routers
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

@app.get("/api/v1/health")
async def health_check():
    return {
        "success": True,
        "message": "API server is healthy",
        "data": {"status": "ok"}
    }


