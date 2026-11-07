
from functools import wraps

from flask import jsonify, g, current_app, request

from ..extensions import get_supabase_admin


def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def _get_requested_hospital_id(kwargs):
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

    # Supports an explicitly selected hospital in the frontend.
    hospital_id = request.headers.get("X-Hospital-ID")

    if hospital_id:
        return str(hospital_id)

    return None


def hospital_access_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):

        user_id = getattr(g, "current_user_id", None)

        if not user_id:
            return _error("Authentication required.", 401)

        try:
            database = get_supabase_admin()

            if database is None:
                return _error(
                    "Hospital access service is unavailable.",
                    503
                )

            # Get all active hospital memberships for this user.
            membership_response = (
                database
                .table("hospital_memberships")
                .select(
                    "id,user_id,hospital_id,role_id,"
                    "membership_status,is_primary"
                )
                .eq("user_id", user_id)
                .eq("membership_status", "active")
                .execute()
            )

            memberships = membership_response.data or []

            if not memberships:
                return _error(
                    "You do not have an active hospital membership.",
                    403
                )

            hospital_id = _get_requested_hospital_id(kwargs)

            # Resolve context automatically when there is only
            # one active hospital or one clearly marked primary.
            if not hospital_id:
                if len(memberships) == 1:
                    hospital_id = str(
                        memberships[0]["hospital_id"]
                    )
                else:
                    primary_memberships = [
                        membership
                        for membership in memberships
                        if membership.get("is_primary") is True
                    ]

                    if len(primary_memberships) == 1:
                        hospital_id = str(
                            primary_memberships[0]["hospital_id"]
                        )
                    else:
                        return _error(
                            "Select a hospital before continuing.",
                            400
                        )

            # Verify that the selected hospital belongs to
            # one of the user's active memberships.
            selected_memberships = [
                membership
                for membership in memberships
                if str(membership.get("hospital_id")) == hospital_id
            ]

            if not selected_memberships:
                return _error(
                    "You do not have active access to this hospital.",
                    403
                )

            hospital_response = (
                database
                .table("hospitals")
                .select("id,name,status")
                .eq("id", hospital_id)
                .limit(1)
                .execute()
            )

            hospitals = hospital_response.data or []

            if not hospitals:
                return _error("Hospital not found.", 404)

            hospital = hospitals[0]

            if hospital.get("status") != "active":
                return _error(
                    "This hospital is not currently active.",
                    403
                )

            g.current_hospital_id = hospital_id
            g.current_memberships = selected_memberships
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
