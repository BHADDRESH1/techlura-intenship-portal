from sqlalchemy import Column, ForeignKey, DateTime, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class ModuleView(BaseUUIDModel):
    __tablename__ = "module_views"

    module_id = Column(UUID(as_uuid=True), ForeignKey("program_modules.id"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    viewed_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    # Relationships
    module = relationship("ProgramModule", back_populates="views")
    user = relationship("User")
