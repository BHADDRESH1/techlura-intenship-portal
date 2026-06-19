from sqlalchemy import Column, String, Boolean, Float, Text, Integer, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Program(BaseUUIDModel):
    __tablename__ = "internship_programs"

    code = Column(String, unique=True, index=True, nullable=False)
    title = Column(String, index=True, nullable=False)
    short_description = Column(String, nullable=True)
    description = Column(Text, nullable=True)
    duration = Column(String, nullable=True) # 15 Days, 1 Month, 3 Months
    category = Column(String, nullable=True) # AI, Python, Web Development, Design
    mode = Column(String, default="Online", nullable=False) # Online, Offline, Hybrid
    price = Column(Float, default=0.0, nullable=False)
    
    start_date = Column(DateTime(timezone=True), nullable=True)
    end_date = Column(DateTime(timezone=True), nullable=True)
    
    eligibility = Column(Text, nullable=True)
    skills_required = Column(Text, nullable=True) # Technical prerequisites
    required_skills = Column(Text, nullable=True) # comma separated duplicate helper if needed
    skills_learned = Column(Text, nullable=True)
    outcome = Column(Text, nullable=True)
    learning_outcomes = Column(Text, nullable=True)
    projects_included = Column(Text, nullable=True)
    
    certificate_included = Column(Boolean, default=True, nullable=False)
    offer_letter_included = Column(Boolean, default=True, nullable=False)
    certificates_issued = Column(Integer, default=0, nullable=False)
    
    maximum_seats = Column(Integer, default=50, nullable=False)
    status = Column(String, default="Draft", nullable=False) # Draft, Published, Applications Open, Applications Closed, Ongoing, Completed, Archived
    
    # Application settings
    opening_date = Column(DateTime(timezone=True), nullable=True)
    closing_date = Column(DateTime(timezone=True), nullable=True)
    max_applications = Column(Integer, nullable=True)
    auto_close_seats = Column(Boolean, default=True, nullable=False)
    allow_waitlist = Column(Boolean, default=False, nullable=False)

    # SEO Metadata
    slug = Column(String, unique=True, index=True, nullable=False)
    meta_title = Column(String, nullable=True)
    meta_description = Column(String, nullable=True)

    # Upload URLs
    thumbnail_url = Column(String, nullable=True)
    brochure_url = Column(String, nullable=True)

    # Mentor Assignments
    primary_mentor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    secondary_mentor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)

    # Relationships
    primary_mentor = relationship("User", foreign_keys=[primary_mentor_id])
    secondary_mentor = relationship("User", foreign_keys=[secondary_mentor_id])
    modules = relationship("ProgramModule", back_populates="program", cascade="all, delete-orphan", order_by="ProgramModule.module_order")
    batches = relationship("InternshipBatch", back_populates="program", cascade="all, delete-orphan")
