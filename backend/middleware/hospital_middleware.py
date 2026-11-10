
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


def _get_requested_hospital_id(kwargs):
    """
    Resolve the requested hospital context.

    Priority:
    1. Explicit route parameter
    2. X-Hospital-ID request header
    3. Query parameter
    4. JSON request body

    The resolved ID is never trusted until active membership
    has been verified against the database.
    """

    hospital_id = kwargs.get("hospital_id")

    if hospital_id:
        return str(hospital_id).strip()

    hospital_id = request.headers.get("X-Hospital-ID")

    if hospital_id:
        return str(hospital_id).strip()

    hospital_id = request.args.get("hospital_id")

    if hospital_id:
        return str(hospital_id).strip()

    data = request.get_json(silent=True)

    if isinstance(data, dict):
        hospital_id = data.get("hospital_id")

        if hospital_id:
            return str(hospital_id).strip()

    return None


def _resolve_department_hospital(database, department_id):
    if not department_id:
        return None

    response = (
        database
        .table("departments")
        .select("hospital_id")
        .eq("id", str(department_id))
        .maybe_single()
        .execute()
    )

    department = response.data

    if not department:
        return None

    return department.get("hospital_id")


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

        try:
            database = get_supabase_admin()

            if database is None:
                current_app.logger.error(
                    "Supabase administrative client unavailable."
                )

                return _error(
                    "Hospital access service unavailable.",
                    503
                )

            hospital_id = _get_requested_hospital_id(kwargs)

            # Department-specific routes may not contain hospital_id.
            if not hospital_id:
                department_id = kwargs.get("department_id")

                if department_id:
                    hospital_id = _resolve_department_hospital(
                        database,
                        department_id
                    )

            if not hospital_id:
                return _error(
                    "Hospital context is required.",
                    400
                )

            # Confirm that the requested hospital exists.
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

            # Never trust a hospital ID supplied by the frontend alone.
            # The authenticated user must have an active membership.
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

            # Make the verified context available to the route.
            g.current_hospital_id = str(hospital_id)
            g.current_hospital = hospital
            g.current_memberships = memberships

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
