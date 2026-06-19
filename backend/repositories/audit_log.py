from models.audit_log import AuditLog
from schemas.audit_log import AuditLogCreate
from repositories.base import BaseRepository

class AuditLogRepository(BaseRepository[AuditLog, AuditLogCreate, AuditLogCreate]):
    pass

audit_log_repo = AuditLogRepository(AuditLog)
