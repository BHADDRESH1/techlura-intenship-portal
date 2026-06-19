from sqlalchemy import Column, String, Date, Time, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class Attendance(BaseUUIDModel):
    __tablename__ = "attendance"

    date = Column(Date, index=True, nullable=False)
    check_in = Column(Time, nullable=True)
    check_out = Column(Time, nullable=True)
    # Status: Present, Late, Absent, Half Day
    status = Column(String, default="Present", nullable=False)

    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    user = relationship("User")
