from functools import wraps

from flask import request, jsonify, g, current_app

from ..extensions import get_supabase_admin


def hospital_access_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        user_id = getattr(
            g,
            "current_user_id",
            None
        )

        if not user_id:
            return jsonify({
                "success": False,
                "message": "Authentication required"
            }), 401

        view_args = request.view_args or {}

        hospital_id = (
            view_args.get("hospital_id")
            or request.headers.get("X-Hospital-ID")
        )

        if not hospital_id:
            return jsonify({
                "success": False,
                "message": "Hospital ID is required"
            }), 400

        try:
            client = get_supabase_admin()

            response = (
                client
                .table("hospital_memberships")
                .select(
                    "id, hospital_id, user_id, role_id, "
                    "membership_status, is_primary"
                )
                .eq("user_id", user_id)
                .eq("hospital_id", hospital_id)
                .eq("membership_status", "active")
                .execute()
            )

            memberships = response.data or []

            if not memberships:
                return jsonify({
                    "success": False,
                    "message": (
                        "You do not have active access "
                        "to this hospital"
                    )
                }), 403

            g.current_memberships = memberships
            g.current_membership = memberships[0]
            g.current_hospital_id = hospital_id

        except Exception:
            current_app.logger.exception(
                "Hospital access verification failed"
            )

            return jsonify({
                "success": False,
                "message": "Unable to verify hospital access"
            }), 500

        return function(*args, **kwargs)

    return decorated
