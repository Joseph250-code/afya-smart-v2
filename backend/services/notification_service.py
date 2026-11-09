from datetime import datetime, timezone
from uuid import UUID

from ..extensions import get_supabase_admin


class NotificationService:
    """User-scoped notification and medication-reminder persistence."""

    @staticmethod
    def _client():
        client = get_supabase_admin()
        if client is None:
            raise RuntimeError("Notification database is unavailable.")
        return client

    @staticmethod
    def _uuid(value, field="ID"):
        try:
            return str(UUID(str(value)))
        except (TypeError, ValueError, AttributeError):
            raise ValueError(f"A valid {field} is required.")

    @staticmethod
    def list_notifications(user_id, unread=False, limit=50, offset=0, hospital_id=None):
        query = (NotificationService._client().table("notifications")
                 .select("*").eq("recipient_id", user_id)
                 .order("created_at", desc=True).range(offset, offset + limit - 1))
        if unread:
            query = query.is_("read_at", "null")
        if hospital_id:
            query = query.or_(f"hospital_id.eq.{hospital_id},hospital_id.is.null")
        return query.execute().data or []

    @staticmethod
    def get_notification(user_id, notification_id):
        result = (NotificationService._client().table("notifications")
                  .select("*").eq("id", NotificationService._uuid(notification_id, "notification ID"))
                  .eq("recipient_id", user_id).limit(1).execute())
        return result.data[0] if result.data else None

    @staticmethod
    def unread_count(user_id, hospital_id=None):
        query = (NotificationService._client().table("notifications")
                 .select("id", count="exact").eq("recipient_id", user_id)
                 .is_("read_at", "null"))
        if hospital_id:
            query = query.or_(f"hospital_id.eq.{hospital_id},hospital_id.is.null")
        result = query.execute()
        return result.count if result.count is not None else len(result.data or [])

    @staticmethod
    def mark_read(user_id, notification_id):
        result = (NotificationService._client().table("notifications")
                  .update({"read_at": datetime.now(timezone.utc).isoformat()})
                  .eq("id", NotificationService._uuid(notification_id, "notification ID"))
                  .eq("recipient_id", user_id).is_("read_at", "null").execute())
        return result.data[0] if result.data else NotificationService.get_notification(user_id, notification_id)

    @staticmethod
    def mark_all_read(user_id, hospital_id=None):
        query = (NotificationService._client().table("notifications")
                 .update({"read_at": datetime.now(timezone.utc).isoformat()})
                 .eq("recipient_id", user_id).is_("read_at", "null"))
        if hospital_id:
            query = query.or_(f"hospital_id.eq.{hospital_id},hospital_id.is.null")
        result = query.execute()
        return len(result.data or [])

    @staticmethod
    def delete(user_id, notification_id):
        result = (NotificationService._client().table("notifications")
                  .delete().eq("id", NotificationService._uuid(notification_id, "notification ID"))
                  .eq("recipient_id", user_id).execute())
        return bool(result.data)

    @staticmethod
    def get_preferences(user_id):
        result = (NotificationService._client().table("notification_preferences")
                  .select("*").eq("profile_id", user_id).limit(1).execute())
        if result.data:
            return result.data[0]
        created = (NotificationService._client().table("notification_preferences")
                   .insert({"profile_id": user_id}).execute())
        return created.data[0] if created.data else {"profile_id": user_id}

    @staticmethod
    def update_preferences(user_id, data):
        allowed = {"in_app_enabled", "email_enabled", "sms_enabled", "push_enabled", "quiet_hours_start", "quiet_hours_end", "language"}
        payload = {key: value for key, value in data.items() if key in allowed}
        payload["profile_id"] = user_id
        result = (NotificationService._client().table("notification_preferences")
                  .upsert(payload, on_conflict="profile_id").execute())
        return result.data[0] if result.data else NotificationService.get_preferences(user_id)

    @staticmethod
    def update_channels(user_id, data):
        allowed = {"in_app_enabled", "email_enabled", "sms_enabled", "push_enabled"}
        return NotificationService.update_preferences(user_id, {k: v for k, v in data.items() if k in allowed})

    @staticmethod
    def list_reminders(user_id, status=None, limit=50):
        query = (NotificationService._client().table("medication_reminders")
                 .select("*").eq("profile_id", user_id)
                 .order("reminder_at").limit(limit))
        if status:
            query = query.eq("status", status)
        return query.execute().data or []

    @staticmethod
    def get_reminder(user_id, reminder_id):
        result = (NotificationService._client().table("medication_reminders")
                  .select("*").eq("id", NotificationService._uuid(reminder_id, "reminder ID"))
                  .eq("profile_id", user_id).limit(1).execute())
        return result.data[0] if result.data else None

    @staticmethod
    def update_reminder(user_id, reminder_id, data):
        allowed = {"status", "reminder_at", "instructions"}
        payload = {k: v for k, v in data.items() if k in allowed}
        if "status" in payload and payload["status"] not in {"scheduled", "snoozed", "cancelled"}:
            raise ValueError("Invalid reminder status.")
        result = (NotificationService._client().table("medication_reminders")
                  .update(payload).eq("id", NotificationService._uuid(reminder_id, "reminder ID"))
                  .eq("profile_id", user_id).execute())
        return result.data[0] if result.data else None

    @staticmethod
    def record_reminder_event(user_id, reminder_id, event, reason=None):
        reminder = NotificationService.get_reminder(user_id, reminder_id)
        if not reminder:
            return None
        result = (NotificationService._client().table("medication_reminder_events")
                  .insert({"reminder_id": reminder["id"], "profile_id": user_id,
                           "event_type": event, "reason": reason}).execute())
        return result.data[0] if result.data else None

    @staticmethod
    def register_device(user_id, data):
        platform = data.get("platform")
        token = data.get("device_token")
        if platform not in {"android", "ios", "web"} or not isinstance(token, str) or not token.strip():
            raise ValueError("A valid device token and platform are required.")
        result = (NotificationService._client().table("notification_devices")
                  .upsert({"profile_id": user_id, "device_token": token.strip(), "platform": platform,
                           "device_name": data.get("device_name")}, on_conflict="profile_id,device_token").execute())
        return result.data[0] if result.data else None

    @staticmethod
    def remove_device(user_id, device_id):
        result = (NotificationService._client().table("notification_devices")
                  .delete().eq("id", NotificationService._uuid(device_id, "device ID"))
                  .eq("profile_id", user_id).execute())
        return bool(result.data)
