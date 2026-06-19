from pydantic import BaseModel, Field, field_validator
from typing import Optional, List, Any
from uuid import UUID
from datetime import datetime

# ----------------- Resource Schemas -----------------
class ModuleResourceBase(BaseModel):
    resource_title: str
    resource_description: Optional[str] = None
    resource_category: str = "resource"  # resource, activity, announcement, reference
    resource_type: str  # PDF, PowerPoint, Word, Excel, Video, YouTube, GitHub Repository, Google Drive, ZIP, Image, External URL
    storage_url: Optional[str] = None
    external_url: Optional[str] = None
    display_order: Optional[int] = 0

class ModuleResourceCreate(ModuleResourceBase):
    pass

class ModuleResourceUpdate(BaseModel):
    resource_title: Optional[str] = None
    resource_description: Optional[str] = None
    resource_category: Optional[str] = None
    resource_type: Optional[str] = None
    storage_url: Optional[str] = None
    external_url: Optional[str] = None
    display_order: Optional[int] = None

class ModuleResourceOut(ModuleResourceBase):
    id: UUID
    module_id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None
    user_progress: Optional[str] = "Not Started"

    class Config:
        from_attributes = True


# ----------------- Progress Schemas -----------------
class ResourceProgressUpdate(BaseModel):
    status: str = Field(..., description="Not Started, In Progress, Completed")

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in ["Not Started", "In Progress", "Completed"]:
            raise ValueError("Status must be one of: Not Started, In Progress, Completed")
        return v

class ResourceProgressOut(BaseModel):
    id: UUID
    user_id: UUID
    resource_id: UUID
    status: str
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ----------------- Module Schemas -----------------
class ProgramModuleBase(BaseModel):
    module_title: str
    module_description: Optional[str] = None
    learning_objectives: Optional[str] = None
    estimated_duration: Optional[str] = None
    module_order: Optional[int] = 0
    unlock_type: Optional[str] = "immediate"  # sequential, manual, date_based, immediate
    unlock_date: Optional[datetime] = None
    is_manually_unlocked: Optional[bool] = False
    prerequisite_module_id: Optional[UUID] = None
    is_published: Optional[bool] = False

    @field_validator("unlock_type")
    @classmethod
    def validate_unlock_type(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["sequential", "manual", "date_based", "immediate"]:
            raise ValueError("unlock_type must be one of: sequential, manual, date_based, immediate")
        return v

class ProgramModuleCreate(ProgramModuleBase):
    program_id: UUID

class ProgramModuleUpdate(BaseModel):
    module_title: Optional[str] = None
    module_description: Optional[str] = None
    learning_objectives: Optional[str] = None
    estimated_duration: Optional[str] = None
    module_order: Optional[int] = None
    unlock_type: Optional[str] = None
    unlock_date: Optional[datetime] = None
    is_manually_unlocked: Optional[bool] = None
    prerequisite_module_id: Optional[UUID] = None
    is_published: Optional[bool] = None

    @field_validator("unlock_type")
    @classmethod
    def validate_unlock_type(cls, v: Optional[str]) -> Optional[str]:
        if v and v not in ["sequential", "manual", "date_based", "immediate"]:
            raise ValueError("unlock_type must be one of: sequential, manual, date_based, immediate")
        return v

# Simplified prerequisite info to avoid circular refs
class PrerequisiteModuleOut(BaseModel):
    id: UUID
    module_title: str
    module_order: int

    class Config:
        from_attributes = True

class ProgramModuleOut(ProgramModuleBase):
    id: UUID
    program_id: UUID
    created_at: datetime
    updated_at: Optional[datetime] = None
    deleted_at: Optional[datetime] = None
    resources: List[ModuleResourceOut] = []
    prerequisite: Optional[PrerequisiteModuleOut] = None
    is_unlocked: Optional[bool] = True  # Computed dynamically per intern view
    completion_status: Optional[str] = "Not Started" # Computed dynamically per intern: Not Started, In Progress, Completed

    class Config:
        from_attributes = True


# ----------------- Bulk Operations Schemas -----------------
class ProgramModuleReorderItem(BaseModel):
    id: UUID
    module_order: int

class ProgramModuleReorderRequest(BaseModel):
    reorders: List[ProgramModuleReorderItem]


# ----------------- Analytics Schemas -----------------
class ModuleAnalyticsOut(BaseModel):
    views: int
    completion_pct: float
    avg_completion_time_hours: float
    most_viewed_resource: Optional[str] = None
