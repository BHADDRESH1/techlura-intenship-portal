from sqlalchemy import Column, String, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Certificate(BaseUUIDModel):
    __tablename__ = "certificates"

    certificate_number = Column(String, unique=True, index=True, nullable=False)
    verification_code = Column(String, unique=True, index=True, nullable=False)
    file_url = Column(String, nullable=True)

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    user = relationship("User")

    program_id = Column(UUID(as_uuid=True), ForeignKey("internship_programs.id"), nullable=False, index=True)
    program = relationship("Program")
