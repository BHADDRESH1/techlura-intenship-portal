from sqlalchemy import Column, ForeignKey, DateTime, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class ResourceView(BaseUUIDModel):
    __tablename__ = "resource_views"

    resource_id = Column(UUID(as_uuid=True), ForeignKey("module_resources.id"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    viewed_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    resource = relationship("ModuleResource", back_populates="views")
    user = relationship("User")
