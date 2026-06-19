from pydantic import BaseModel
from typing import Optional
from uuid import UUID
from datetime import datetime

class NotificationBase(BaseModel):
    title: str
    message: str
    is_read: Optional[bool] = False
    user_id: Optional[UUID] = None

class NotificationCreate(NotificationBase):
    pass

class NotificationOut(NotificationBase):
    id: UUID
    created_at: datetime

    class Config:
        from_attributes = True
