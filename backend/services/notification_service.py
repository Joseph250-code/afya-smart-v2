
from datetime import datetime, timezone
from uuid import UUID

from ..extensions import get_supabase_admin


class NotificationService:
    """User-scoped notification and medication-reminder persistence."""

    PREFERENCE_FIELDS = {
        "in_app_enabled",
        "email_enabled",
        "sms_enabled",
        "push_enabled",
        "quiet_hours_start",
        "quiet_hours_end",
        "language",
    }

    REMINDER_STATUSES = {
        "scheduled",
        "snoozed",
        "completed",
        "cancelled",
    }

    @staticmethod
    def _client():
        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Notification database is unavailable."
            )

        return client

    @staticmethod
    def _uuid(value, field="ID"):
        try:
            return str(UUID(str(value)))

        except (TypeError, ValueError, AttributeError):
            raise ValueError(
                f"A valid {field} is required."
            )

    @staticmethod
    def create_notification(
        recipient_id,
        title,
        message,
        notification_type="general",
        hospital_id=None,
        data=None,
        delivery_status="in_app",
    ):
        """Create a persisted in-app notification using migration 021 fields."""
        recipient_id = NotificationService._uuid(
            recipient_id,
            "recipient ID",
        )

        if not isinstance(title, str) or not title.strip():
            raise ValueError(
                "Notification title is required."
            )

        if not isinstance(message, str) or not message.strip():
            raise ValueError(
                "Notification message is required."
            )

        if data is not None and not isinstance(data, dict):
            raise ValueError(
                "Notification data must be an object."
            )

        payload = {
            "recipient_id": recipient_id,
            "title": title.strip(),
            "message": message.strip(),
            "notification_type": notification_type or "general",
            "data": data or {},
            "delivery_status": delivery_status,
        }

        if hospital_id:
            payload["hospital_id"] = NotificationService._uuid(
                hospital_id,
                "hospital ID",
            )

        result = (
            NotificationService._client()
            .table("notifications")
            .insert(payload)
            .execute()
        )

        if result.data:
            return result.data[0]

        raise RuntimeError(
            "Notification could not be created."
        )

    @staticmethod
    def list_notifications(
        user_id,
        unread=False,
        limit=50,
        offset=0,
        hospital_id=None,
    ):
        limit = max(1, min(int(limit), 100))
        offset = max(0, int(offset))

        query = (
            NotificationService._client()
            .table("notifications")
            .select("*")
            .eq(
                "recipient_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if unread:
            query = query.is_("read_at", "null")

        if hospital_id:
            hospital_id = NotificationService._uuid(
                hospital_id,
                "hospital ID",
            )

            query = query.or_(
                f"hospital_id.eq.{hospital_id},hospital_id.is.null"
            )

        return query.execute().data or []

    @staticmethod
    def get_notification(user_id, notification_id):
        result = (
            NotificationService._client()
            .table("notifications")
            .select("*")
            .eq(
                "id",
                NotificationService._uuid(
                    notification_id,
                    "notification ID",
                ),
            )
            .eq(
                "recipient_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .limit(1)
            .execute()
        )

        return result.data[0] if result.data else None

    @staticmethod
    def unread_count(user_id, hospital_id=None):
        query = (
            NotificationService._client()
            .table("notifications")
            .select("id", count="exact")
            .eq(
                "recipient_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .is_("read_at", "null")
        )

        if hospital_id:
            hospital_id = NotificationService._uuid(
                hospital_id,
                "hospital ID",
            )

            query = query.or_(
                f"hospital_id.eq.{hospital_id},hospital_id.is.null"
            )

        result = query.execute()

        return (
            result.count
            if result.count is not None
            else len(result.data or [])
        )

    @staticmethod
    def mark_read(user_id, notification_id):
        user_id = NotificationService._uuid(
            user_id,
            "user ID",
        )

        notification_id = NotificationService._uuid(
            notification_id,
            "notification ID",
        )

        result = (
            NotificationService._client()
            .table("notifications")
            .update({
                "read_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", notification_id)
            .eq("recipient_id", user_id)
            .is_("read_at", "null")
            .execute()
        )

        return (
            result.data[0]
            if result.data
            else NotificationService.get_notification(
                user_id,
                notification_id,
            )
        )

    @staticmethod
    def mark_all_read(user_id, hospital_id=None):
        query = (
            NotificationService._client()
            .table("notifications")
            .update({
                "read_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq(
                "recipient_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .is_("read_at", "null")
        )

        if hospital_id:
            hospital_id = NotificationService._uuid(
                hospital_id,
                "hospital ID",
            )

            query = query.or_(
                f"hospital_id.eq.{hospital_id},hospital_id.is.null"
            )

        result = query.execute()

        return len(result.data or [])

    @staticmethod
    def delete(user_id, notification_id):
        result = (
            NotificationService._client()
            .table("notifications")
            .delete()
            .eq(
                "id",
                NotificationService._uuid(
                    notification_id,
                    "notification ID",
                ),
            )
            .eq(
                "recipient_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .execute()
        )

        return bool(result.data)

    @staticmethod
    def get_preferences(user_id):
        user_id = NotificationService._uuid(
            user_id,
            "user ID",
        )

        client = NotificationService._client()

        result = (
            client.table("notification_preferences")
            .select("*")
            .eq("profile_id", user_id)
            .limit(1)
            .execute()
        )

        if result.data:
            return result.data[0]

        created = (
            client.table("notification_preferences")
            .insert({
                "profile_id": user_id
            })
            .execute()
        )

        return (
            created.data[0]
            if created.data
            else {
                "profile_id": user_id,
                "in_app_enabled": True,
                "email_enabled": True,
                "sms_enabled": False,
                "push_enabled": False,
            }
        )

    @staticmethod
    def update_preferences(user_id, data):
        user_id = NotificationService._uuid(
            user_id,
            "user ID",
        )

        payload = {
            key: value
            for key, value in data.items()
            if key in NotificationService.PREFERENCE_FIELDS
        }

        if (
            "language" in payload
            and payload["language"] not in {"en", "sw"}
        ):
            raise ValueError(
                "Language must be 'en' or 'sw'."
            )

        for key in (
            "in_app_enabled",
            "email_enabled",
            "sms_enabled",
            "push_enabled",
        ):
            if key in payload and not isinstance(payload[key], bool):
                raise ValueError(
                    f"{key} must be a boolean."
                )

        payload["profile_id"] = user_id

        result = (
            NotificationService._client()
            .table("notification_preferences")
            .upsert(
                payload,
                on_conflict="profile_id",
            )
            .execute()
        )

        return (
            result.data[0]
            if result.data
            else NotificationService.get_preferences(user_id)
        )

    @staticmethod
    def update_channels(user_id, data):
        allowed = {
            "in_app_enabled",
            "email_enabled",
            "sms_enabled",
            "push_enabled",
        }

        return NotificationService.update_preferences(
            user_id,
            {
                key: value
                for key, value in data.items()
                if key in allowed
            },
        )

    @staticmethod
    def list_reminders(user_id, status=None, limit=50):
        limit = max(1, min(int(limit), 100))

        query = (
            NotificationService._client()
            .table("medication_reminders")
            .select("*")
            .eq(
                "profile_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .order("reminder_at")
            .limit(limit)
        )

        if status:
            if status not in NotificationService.REMINDER_STATUSES:
                raise ValueError(
                    "Invalid medication reminder status."
                )

            query = query.eq("status", status)

        return query.execute().data or []

    @staticmethod
    def get_reminder(user_id, reminder_id):
        result = (
            NotificationService._client()
            .table("medication_reminders")
            .select("*")
            .eq(
                "id",
                NotificationService._uuid(
                    reminder_id,
                    "reminder ID",
                ),
            )
            .eq(
                "profile_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .limit(1)
            .execute()
        )

        return result.data[0] if result.data else None

    @staticmethod
    def update_reminder(user_id, reminder_id, data):
        allowed = {
            "status",
            "reminder_at",
            "instructions",
        }

        payload = {
            key: value
            for key, value in data.items()
            if key in allowed
        }

        if not payload:
            raise ValueError(
                "No supported reminder fields were supplied."
            )

        if (
            "status" in payload
            and payload["status"] not in NotificationService.REMINDER_STATUSES
        ):
            raise ValueError(
                "Invalid medication reminder status."
            )

        result = (
            NotificationService._client()
            .table("medication_reminders")
            .update(payload)
            .eq(
                "id",
                NotificationService._uuid(
                    reminder_id,
                    "reminder ID",
                ),
            )
            .eq(
                "profile_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .execute()
        )

        return result.data[0] if result.data else None

    @staticmethod
    def record_reminder_event(
        user_id,
        reminder_id,
        event,
        reason=None,
    ):
        if event not in {"taken", "skipped"}:
            raise ValueError(
                "Reminder event must be 'taken' or 'skipped'."
            )

        user_id = NotificationService._uuid(
            user_id,
            "user ID",
        )

        reminder = NotificationService.get_reminder(
            user_id,
            reminder_id,
        )

        if not reminder:
            return None

        result = (
            NotificationService._client()
            .table("medication_reminder_events")
            .insert({
                "reminder_id": reminder["id"],
                "profile_id": user_id,
                "event_type": event,
                "reason": reason,
            })
            .execute()
        )

        if event == "taken":
            (
                NotificationService._client()
                .table("medication_reminders")
                .update({
                    "status": "completed"
                })
                .eq("id", reminder["id"])
                .eq("profile_id", user_id)
                .execute()
            )

        return result.data[0] if result.data else None

    @staticmethod
    def register_device(user_id, data):
        platform = data.get("platform")
        token = data.get("device_token")

        if (
            platform not in {"android", "ios", "web"}
            or not isinstance(token, str)
            or not token.strip()
        ):
            raise ValueError(
                "A valid device token and platform are required."
            )

        result = (
            NotificationService._client()
            .table("notification_devices")
            .upsert(
                {
                    "profile_id": NotificationService._uuid(
                        user_id,
                        "user ID",
                    ),
                    "device_token": token.strip(),
                    "platform": platform,
                    "device_name": data.get("device_name"),
                    "is_active": True,
                    "last_seen_at": datetime.now(
                        timezone.utc
                    ).isoformat(),
                },
                on_conflict="profile_id,device_token",
            )
            .execute()
        )

        return result.data[0] if result.data else None

    @staticmethod
    def remove_device(user_id, device_id):
        result = (
            NotificationService._client()
            .table("notification_devices")
            .delete()
            .eq(
                "id",
                NotificationService._uuid(
                    device_id,
                    "device ID",
                ),
            )
            .eq(
                "profile_id",
                NotificationService._uuid(
                    user_id,
                    "user ID",
                ),
            )
            .execute()
        )

        return bool(result.data)
