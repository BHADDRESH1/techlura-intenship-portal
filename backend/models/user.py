from sqlalchemy import Column, String, Boolean, ForeignKey, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from models.base import BaseUUIDModel

class User(BaseUUIDModel):
    __tablename__ = "users"

    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    full_name = Column(String, index=True, nullable=True)
    phone = Column(String, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    is_superuser = Column(Boolean, default=False, nullable=False)
    first_login_password_change = Column(Boolean, default=True, nullable=False)
    
    # For Supabase Auth Integration
    supabase_id = Column(String, unique=True, index=True, nullable=True)
    profile_image_url = Column(String, nullable=True)

    # Department & Designation details
    department = Column(String, nullable=True)
    designation = Column(String, nullable=True)
    
    # User status: active, inactive, suspended
    status = Column(String, default="active", nullable=False)
    
    # Activity timestamps
    last_login = Column(DateTime(timezone=True), nullable=True)
    last_logout = Column(DateTime(timezone=True), nullable=True)
    last_password_change = Column(DateTime(timezone=True), nullable=True)

    role_id = Column(UUID(as_uuid=True), ForeignKey("roles.id"), nullable=True, index=True)
    role = relationship("Role")
    enrollments = relationship("InternEnrollment", foreign_keys="[InternEnrollment.intern_id]", back_populates="intern", cascade="all, delete-orphan")
