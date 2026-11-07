
from functools import wraps

from flask import jsonify, g, current_app

from ..extensions import get_supabase_admin


def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def platform_admin_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):

        # Ensure the user has already been authenticated.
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
                    "Platform administrator verification unavailable."
                )

                return _error(
                    "Platform authorization service is unavailable.",
                    503
                )

            # Check for an explicit platform administrator assignment.
            response = (
                database
                .table("platform_admin_assignments")
                .select("profile_id")
                .eq("profile_id", user_id)
                .maybe_single()
                .execute()
            )

            assignment = response.data

            if not assignment:
                return _error(
                    "Platform administrator access is required.",
                    403
                )

            # Store verified platform administrator status
            # in the current request context.
            g.is_platform_admin = True

            return function(*args, **kwargs)

        except Exception:
            current_app.logger.exception(
                "Platform administrator verification failed."
            )

            return _error(
                "Unable to verify platform administrator access.",
                500
            )

    return decorated
