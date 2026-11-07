
from functools import wraps

from flask import (
    jsonify,
    g,
    current_app,
    request
)

from ..extensions import get_supabase_admin


def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def _get_hospital_id(kwargs):
    """
    Resolve hospital context from an explicit route parameter,
    query parameter, or JSON request body.

    This middleware intentionally does not infer hospital ownership
    from arbitrary resource IDs. Resource-specific routes must verify
    ownership inside their service methods.
    """

    hospital_id = kwargs.get("hospital_id")

    if hospital_id:
        return str(hospital_id)

    hospital_id = request.args.get("hospital_id")

    if hospital_id:
        return str(hospital_id)

    data = request.get_json(silent=True)

    if isinstance(data, dict):
        hospital_id = data.get("hospital_id")

        if hospital_id:
            return str(hospital_id)

    return None


def hospital_access_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):

        user_id = getattr(
            g,
            "current_user_id",
            None
        )

        if not user_id:
            return _error(
                "Authentication required.",
                401
            )

        hospital_id = _get_hospital_id(kwargs)

        if not hospital_id:
            return _error(
                "Hospital context is required.",
                400
            )

        try:
            database = get_supabase_admin()

            if database is None:
                current_app.logger.error(
                    "Supabase administrative client unavailable."
                )

                return _error(
                    "Hospital access service is unavailable.",
                    503
                )

            hospital_response = (
                database
                .table("hospitals")
                .select("id,name,status")
                .eq("id", hospital_id)
                .maybe_single()
                .execute()
            )

            hospital = hospital_response.data

            if not hospital:
                return _error(
                    "Hospital not found.",
                    404
                )

            if hospital.get("status") != "active":
                return _error(
                    "This hospital is not currently active.",
                    403
                )

            membership_response = (
                database
                .table("hospital_memberships")
                .select(
                    "id,user_id,hospital_id,role_id,"
                    "membership_status,is_primary"
                )
                .eq("user_id", user_id)
                .eq("hospital_id", hospital_id)
                .eq("membership_status", "active")
                .execute()
            )

            memberships = membership_response.data or []

            if not memberships:
                return _error(
                    "You do not have active access to this hospital.",
                    403
                )

            g.current_hospital_id = hospital_id
            g.current_memberships = memberships
            g.current_hospital = hospital

            return function(*args, **kwargs)

        except Exception:
            current_app.logger.exception(
                "Hospital access verification failed."
            )

            return _error(
                "Unable to verify hospital access.",
                500
            )

    return decorated
