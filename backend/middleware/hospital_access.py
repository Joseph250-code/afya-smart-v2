from functools import wraps

from flask import request, jsonify, g, current_app

from .. import extensions


def hospital_access_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        user = getattr(
            g,
            "current_user",
            None
        )

        if not user:
            return jsonify({
                "error": "Authentication required"
            }), 401

        view_args = request.view_args or {}

        hospital_id = (
            view_args.get("hospital_id")
            or request.headers.get("X-Hospital-ID")
        )

        if not hospital_id:
            return jsonify({
                "error": "Hospital ID is required"
            }), 400

        try:
            client = extensions.get_supabase_admin()

            response = (
                client
                .table("hospital_memberships")
                .select("*")
                .eq("user_id", user.id)
                .eq("hospital_id", hospital_id)
                .eq("membership_status", "active")
                .execute()
            )

            memberships = response.data or []

            if not memberships:
                return jsonify({
                    "error": (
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
                "error": "Unable to verify hospital access"
            }), 500

        return function(*args, **kwargs)

    return decorated
