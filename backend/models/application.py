from sqlalchemy import Column, String, Boolean, ForeignKey, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Application(BaseUUIDModel):
    __tablename__ = "applications"

    full_name = Column(String, index=True, nullable=False)
    email = Column(String, index=True, nullable=False)
    phone = Column(String, nullable=True)
    college = Column(String, nullable=True)
    branch = Column(String, nullable=True)
    year = Column(String, nullable=True)
    resume_url = Column(String, nullable=True)
    linkedin_url = Column(String, nullable=True)
    github_url = Column(String, nullable=True)
    portfolio_url = Column(String, nullable=True)
    skills = Column(Text, nullable=True)
    experience = Column(Text, nullable=True)
    preferred_duration = Column(String, nullable=True)
    why_join = Column(Text, nullable=True)
    declaration = Column(Boolean, default=True, nullable=False)

    program_id = Column(UUID(as_uuid=True), ForeignKey("internship_programs.id"), nullable=False, index=True)
    program = relationship("Program")

    # Status: Submitted, Under Review, Interview Scheduled, Selected, Rejected, Offer Sent, Joined, Completed
    status = Column(String, default="Submitted", nullable=False, index=True)

    # Certificate eligibility flag — set True by progress engine when all mandatory
    # activities are approved and all modules completed. Does NOT auto-generate certificate.
    ready_for_certificate = Column(Boolean, default=False, nullable=False)
