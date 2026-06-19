from sqlalchemy import Column, String, Text, Integer, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class ModuleResource(BaseUUIDModel):
    __tablename__ = "module_resources"

    module_id = Column(UUID(as_uuid=True), ForeignKey("program_modules.id"), nullable=False, index=True)
    resource_title = Column(String, nullable=False)
    resource_description = Column(Text, nullable=True)
    resource_category = Column(String, default="resource", nullable=False) # resource, activity, announcement, reference
    resource_type = Column(String, nullable=False) # PDF, Video, YouTube, GitHub, External URL, etc.
    storage_url = Column(String, nullable=True)
    external_url = Column(String, nullable=True)
    display_order = Column(Integer, default=0, nullable=False)

    # Relationships
    module = relationship("ProgramModule", back_populates="resources")
    progress_records = relationship("ResourceProgress", back_populates="resource", cascade="all, delete-orphan")
    views = relationship("ResourceView", back_populates="resource", cascade="all, delete-orphan")
