
from flask import Blueprint, current_app, g, jsonify, request

from ..middleware.authentication import authentication_required
from ..services.notification_service import NotificationService


notification_bp = Blueprint(
    "notifications",
    __name__,
)


def _user_id():
    return getattr(g, "current_user_id", None)


def _error(message, status=400):
    return jsonify({
        "success": False,
        "message": str(message),
    }), status


def _ok(data, message="Success", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data,
    }), status


def _limit():
    try:
        limit = int(request.args.get("limit", 50))
        offset = int(request.args.get("offset", 0))
    except (TypeError, ValueError):
        raise ValueError("Invalid pagination values.")

    if limit < 1 or limit > 100 or offset < 0:
        raise ValueError(
            "Limit must be 1-100 and offset cannot be negative."
        )

    return limit, offset


def _hospital_id():
    return request.args.get("hospital_id") or None


@notification_bp.get("/", strict_slashes=False)
@authentication_required
def list_notifications():
    try:
        limit, offset = _limit()

        data = NotificationService.list_notifications(
            _user_id(),
            unread=request.args.get("unread") == "true",
            limit=limit,
            offset=offset,
            hospital_id=_hospital_id(),
        )

        return _ok(
            data,
            "Notifications retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification listing failed."
        )
        return _error(
            "Unable to retrieve notifications.",
            500,
        )


@notification_bp.get("/unread")
@authentication_required
def unread_notifications():
    try:
        limit, offset = _limit()

        data = NotificationService.list_notifications(
            _user_id(),
            unread=True,
            limit=limit,
            offset=offset,
            hospital_id=_hospital_id(),
        )

        return _ok(
            data,
            "Unread notifications retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Unread notification listing failed."
        )
        return _error(
            "Unable to retrieve unread notifications.",
            500,
        )


@notification_bp.get("/unread/count")
@authentication_required
def unread_count():
    try:
        count = NotificationService.unread_count(
            _user_id(),
            _hospital_id(),
        )

        return _ok(
            {"count": count},
            "Unread count retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Unread notification count failed."
        )
        return _error(
            "Unable to retrieve unread notification count.",
            500,
        )


@notification_bp.patch("/read-all")
@authentication_required
def mark_all_read():
    try:
        count = NotificationService.mark_all_read(
            _user_id(),
            _hospital_id(),
        )

        return _ok(
            {"updated": count},
            "Notifications marked as read.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Mark all notifications read failed."
        )
        return _error(
            "Unable to update notifications.",
            500,
        )


@notification_bp.get("/preferences")
@authentication_required
def get_preferences():
    try:
        return _ok(
            NotificationService.get_preferences(_user_id()),
            "Notification preferences retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification preferences retrieval failed."
        )
        return _error(
            "Unable to retrieve notification preferences.",
            500,
        )


@notification_bp.put("/preferences")
@authentication_required
def update_preferences():
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return _error(
            "Request body must be a JSON object.",
            400,
        )

    try:
        result = NotificationService.update_preferences(
            _user_id(),
            data,
        )

        return _ok(
            result,
            "Preferences updated.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification preferences update failed."
        )
        return _error(
            "Unable to update notification preferences.",
            500,
        )


@notification_bp.patch("/preferences/channels")
@authentication_required
def update_channels():
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return _error(
            "Request body must be a JSON object.",
            400,
        )

    try:
        result = NotificationService.update_channels(
            _user_id(),
            data,
        )

        return _ok(
            result,
            "Channel preferences updated.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification channel update failed."
        )
        return _error(
            "Unable to update notification channels.",
            500,
        )


@notification_bp.get("/delivery-history")
@authentication_required
def delivery_history():
    try:
        limit, offset = _limit()

        data = NotificationService.list_notifications(
            _user_id(),
            unread=False,
            limit=limit,
            offset=offset,
            hospital_id=_hospital_id(),
        )

        return _ok(
            data,
            "Notification history retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification delivery history failed."
        )
        return _error(
            "Unable to retrieve delivery history.",
            500,
        )


@notification_bp.post("/devices")
@authentication_required
def register_device():
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return _error(
            "Request body must be a JSON object.",
            400,
        )

    try:
        result = NotificationService.register_device(
            _user_id(),
            data,
        )

        return _ok(
            result,
            "Device registered.",
            201,
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Device registration failed."
        )
        return _error(
            "Unable to register device.",
            500,
        )


@notification_bp.delete("/devices/<device_id>")
@authentication_required
def remove_device(device_id):
    try:
        if not NotificationService.remove_device(
            _user_id(),
            device_id,
        ):
            return _error(
                "Device not found.",
                404,
            )

        return _ok(
            None,
            "Device removed.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Device removal failed."
        )
        return _error(
            "Unable to remove device.",
            500,
        )


@notification_bp.get("/medication-reminders")
@authentication_required
def list_medication_reminders():
    try:
        limit, _ = _limit()

        data = NotificationService.list_reminders(
            _user_id(),
            status=request.args.get("status"),
            limit=limit,
        )

        return _ok(
            data,
            "Medication reminders retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Medication reminders retrieval failed."
        )
        return _error(
            "Unable to retrieve medication reminders.",
            500,
        )


@notification_bp.get("/medication-reminders/<reminder_id>")
@authentication_required
def get_medication_reminder(reminder_id):
    try:
        item = NotificationService.get_reminder(
            _user_id(),
            reminder_id,
        )

        if not item:
            return _error(
                "Reminder not found.",
                404,
            )

        return _ok(
            item,
            "Medication reminder retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Medication reminder retrieval failed."
        )
        return _error(
            "Unable to retrieve medication reminder.",
            500,
        )


@notification_bp.patch("/medication-reminders/<reminder_id>")
@authentication_required
def update_medication_reminder(reminder_id):
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return _error(
            "Request body must be a JSON object.",
            400,
        )

    try:
        item = NotificationService.update_reminder(
            _user_id(),
            reminder_id,
            data,
        )

        if not item:
            return _error(
                "Reminder not found.",
                404,
            )

        return _ok(
            item,
            "Medication reminder updated.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Medication reminder update failed."
        )
        return _error(
            "Unable to update medication reminder.",
            500,
        )


@notification_bp.post("/medication-reminders/<reminder_id>/taken")
@authentication_required
def record_reminder_taken(reminder_id):
    try:
        item = NotificationService.record_reminder_event(
            _user_id(),
            reminder_id,
            "taken",
        )

        if not item:
            return _error(
                "Reminder not found.",
                404,
            )

        return _ok(
            item,
            "Medication event recorded.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Medication taken event failed."
        )
        return _error(
            "Unable to record medication event.",
            500,
        )


@notification_bp.post("/medication-reminders/<reminder_id>/skipped")
@authentication_required
def record_reminder_skipped(reminder_id):
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return _error(
            "Request body must be a JSON object.",
            400,
        )

    try:
        item = NotificationService.record_reminder_event(
            _user_id(),
            reminder_id,
            "skipped",
            data.get("reason"),
        )

        if not item:
            return _error(
                "Reminder not found.",
                404,
            )

        return _ok(
            item,
            "Medication event recorded.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Medication skipped event failed."
        )
        return _error(
            "Unable to record medication event.",
            500,
        )


@notification_bp.get("/<notification_id>")
@authentication_required
def get_notification(notification_id):
    try:
        item = NotificationService.get_notification(
            _user_id(),
            notification_id,
        )

        if not item:
            return _error(
                "Notification not found.",
                404,
            )

        return _ok(
            item,
            "Notification retrieved.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification retrieval failed."
        )
        return _error(
            "Unable to retrieve notification.",
            500,
        )


@notification_bp.patch("/<notification_id>/read")
@authentication_required
def mark_notification_read(notification_id):
    try:
        item = NotificationService.mark_read(
            _user_id(),
            notification_id,
        )

        if not item:
            return _error(
                "Notification not found.",
                404,
            )

        return _ok(
            item,
            "Notification marked as read.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Mark notification read failed."
        )
        return _error(
            "Unable to update notification.",
            500,
        )


@notification_bp.post("/<notification_id>/retry")
@authentication_required
def retry_notification(notification_id):
    # External delivery is not claimed until a provider/worker
    # is configured. In-app persistence alone does not send SMS,
    # email or push notifications.
    try:
        item = NotificationService.get_notification(
            _user_id(),
            notification_id,
        )

        if not item:
            return _error(
                "Notification not found.",
                404,
            )

        return _error(
            "External notification delivery is not configured on this deployment.",
            501,
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification retry check failed."
        )
        return _error(
            "Unable to retry notification.",
            500,
        )


@notification_bp.delete("/<notification_id>")
@authentication_required
def delete_notification(notification_id):
    try:
        if not NotificationService.delete(
            _user_id(),
            notification_id,
        ):
            return _error(
                "Notification not found.",
                404,
            )

        return _ok(
            None,
            "Notification deleted.",
        )

    except ValueError as exc:
        return _error(exc, 400)

    except Exception:
        current_app.logger.exception(
            "Notification deletion failed."
        )
        return _error(
            "Unable to delete notification.",
            500,
        )
