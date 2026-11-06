
import ipaddress

from flask import (
    g,
    has_request_context,
    request,
    current_app,
    has_app_context
)

from ..extensions import get_supabase_admin


class AuditService:

    @staticmethod
    def _get_client_ip():
        """
        Use Flask's remote_addr.

        Do not trust X-Forwarded-For unless the application is
        configured to accept forwarded headers from trusted proxies.
        """

        if not has_request_context():
            return None

        candidate = request.remote_addr

        if not candidate:
            return None

        try:
            return str(
                ipaddress.ip_address(candidate)
            )
        except ValueError:
            return None

    @staticmethod
    def log(
        action,
        entity_type,
        entity_id=None,
        hospital_id=None,
        actor_id=None,
        metadata=None
    ):
        if (
            not isinstance(action, str)
            or not action.strip()
        ):
            raise ValueError(
                "A valid audit action is required."
            )

        if (
            not isinstance(entity_type, str)
            or not entity_type.strip()
        ):
            raise ValueError(
                "A valid entity type is required."
            )

        if metadata is not None and not isinstance(metadata, dict):
            raise ValueError(
                "Audit metadata must be a dictionary."
            )

        database = get_supabase_admin()

        if database is None:
            raise RuntimeError(
                "Audit database connection is unavailable."
            )

        if has_request_context():
            actor_id = actor_id or getattr(
                g,
                "current_user_id",
                None
            )

            hospital_id = hospital_id or getattr(
                g,
                "current_hospital_id",
                None
            )

            ip_address = AuditService._get_client_ip()

            user_agent = request.headers.get(
                "User-Agent",
                ""
            )[:1000]

        else:
            ip_address = None
            user_agent = None

        record = {
            "actor_id": actor_id,
            "hospital_id": hospital_id,
            "action": action.strip(),
            "entity_type": entity_type.strip(),
            "entity_id": str(entity_id) if entity_id else None,
            "metadata": metadata or {},
            "ip_address": ip_address,
            "user_agent": user_agent
        }

        response = (
            database
            .table("audit_logs")
            .insert(record)
            .execute()
        )

        return response.data or record

    @staticmethod
    def log_or_raise(
        action,
        entity_type,
        entity_id=None,
        hospital_id=None,
        actor_id=None,
        metadata=None
    ):
        try:
            return AuditService.log(
                action=action,
                entity_type=entity_type,
                entity_id=entity_id,
                hospital_id=hospital_id,
                actor_id=actor_id,
                metadata=metadata
            )

        except Exception:
            if has_app_context():
                current_app.logger.exception(
                    "Critical audit logging operation failed."
                )

            raise
