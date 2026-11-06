from flask import g, has_request_context, request, current_app

from ..extensions import get_supabase_admin


class AuditService:

    @staticmethod
    def log(
        action,
        entity_type,
        entity_id=None,
        hospital_id=None,
        actor_id=None,
        metadata=None
    ):
        if not action or not entity_type:
            raise ValueError(
                "Audit action and entity type are required."
            )

        if not isinstance(metadata, dict) and metadata is not None:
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

            ip_address = request.headers.get(
                "X-Forwarded-For",
                request.remote_addr
            )

            if ip_address and "," in ip_address:
                ip_address = ip_address.split(",")[0].strip()

            user_agent = request.headers.get(
                "User-Agent",
                ""
            )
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
            current_app.logger.exception(
                "Critical audit logging operation failed."
            )
            raise
