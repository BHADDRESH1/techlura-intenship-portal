from sqlalchemy import Column, String, ForeignKey, DateTime, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class ResourceProgress(BaseUUIDModel):
    __tablename__ = "resource_progress"

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    resource_id = Column(UUID(as_uuid=True), ForeignKey("module_resources.id"), nullable=False, index=True)
    status = Column(String, default="Not Started", nullable=False) # Not Started, In Progress, Completed
    completed_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    resource = relationship("ModuleResource", back_populates="progress_records")
    user = relationship("User")

    __table_args__ = (
        UniqueConstraint("user_id", "resource_id", name="uq_user_resource"),
    )
