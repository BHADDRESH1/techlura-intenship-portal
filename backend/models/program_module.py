from sqlalchemy import Column, String, Text, Integer, ForeignKey, Boolean, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class ProgramModule(BaseUUIDModel):
    __tablename__ = "program_modules"

    program_id = Column(UUID(as_uuid=True), ForeignKey("internship_programs.id"), nullable=False, index=True)
    module_title = Column(String, nullable=False)
    module_description = Column(Text, nullable=True)
    learning_objectives = Column(Text, nullable=True)
    estimated_duration = Column(String, nullable=True)
    module_order = Column(Integer, default=0, nullable=False)
    unlock_type = Column(String, default="immediate", nullable=False) # sequential, manual, date_based, immediate
    unlock_date = Column(DateTime(timezone=True), nullable=True)
    is_manually_unlocked = Column(Boolean, default=False, nullable=False)
    prerequisite_module_id = Column(UUID(as_uuid=True), ForeignKey("program_modules.id"), nullable=True, index=True)
    is_published = Column(Boolean, default=False, nullable=False)

    # Relationships
    program = relationship("Program", back_populates="modules")
    prerequisite = relationship("ProgramModule", remote_side="[ProgramModule.id]")
    resources = relationship("ModuleResource", back_populates="module", cascade="all, delete-orphan", order_by="ModuleResource.display_order")
    activities = relationship("ModuleAssignment", back_populates="module", cascade="all, delete-orphan", order_by="ModuleAssignment.display_order")
    views = relationship("ModuleView", back_populates="module", cascade="all, delete-orphan")


