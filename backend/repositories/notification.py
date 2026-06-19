from models.notification import Notification
from schemas.notification import NotificationCreate
from repositories.base import BaseRepository

class NotificationRepository(BaseRepository[Notification, NotificationCreate, NotificationCreate]):
    pass

notification_repo = NotificationRepository(Notification)
