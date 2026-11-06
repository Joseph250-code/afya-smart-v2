from functools import wraps

from flask import jsonify, g, current_app

from ..extensions import get_supabase_admin


def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def permission_required(permission_code):
    if (
        not isinstance(permission_code, str)
        or not permission_code.strip()
    ):
        raise ValueError(
            "A valid permission code is required."
        )

    permission_code = permission_code.strip()

    def decorator(function):
        @wraps(function)
        def decorated(*args, **kwargs):
            user_id = getattr(
                g,
                "current_user_id",
                None
            )

            hospital_id = getattr(
                g,
                "current_hospital_id",
                None
            )

            if not user_id:
                return _error(
                    "Authentication required.",
                    401
                )

            if not hospital_id:
                return _error(
                    "Hospital context is required.",
                    400
                )

            memberships = getattr(
                g,
                "current_memberships",
                []
            )

            if not isinstance(memberships, list):
                return _error(
                    "Invalid hospital membership context.",
                    403
                )

            active_memberships = [
                membership
                for membership in memberships
                if (
                    isinstance(membership, dict)
                    and str(membership.get("user_id")) == str(user_id)
                    and str(membership.get("hospital_id")) == str(hospital_id)
                    and membership.get("membership_status") == "active"
                    and membership.get("role_id")
                )
            ]

            if not active_memberships:
                return _error(
                    "No active membership for this hospital.",
                    403
                )

            try:
                database = get_supabase_admin()

                if database is None:
                    current_app.logger.error(
                        "Supabase permission client unavailable."
                    )

                    return _error(
                        "Permission service is unavailable.",
                        503
                    )

                role_ids = list({
                    membership["role_id"]
                    for membership in active_memberships
                })

                assignments_response = (
                    database
                    .table("role_permissions")
                    .select("permission_id")
                    .in_("role_id", role_ids)
                    .execute()
                )

                assignments = assignments_response.data or []

                permission_ids = list({
                    assignment["permission_id"]
                    for assignment in assignments
                    if (
                        isinstance(assignment, dict)
                        and assignment.get("permission_id")
                    )
                })

                if not permission_ids:
                    return _error(
                        "You do not have permission to perform this action.",
                        403
                    )

                permissions_response = (
                    database
                    .table("permissions")
                    .select("id,code")
                    .in_("id", permission_ids)
                    .execute()
                )

                available_permissions = {
                    permission["code"]
                    for permission in (
                        permissions_response.data or []
                    )
                    if (
                        isinstance(permission, dict)
                        and permission.get("code")
                    )
                }

                if permission_code not in available_permissions:
                    return _error(
                        "You do not have permission to perform this action.",
                        403
                    )

                g.current_role_ids = role_ids
                g.current_permissions = available_permissions

            except Exception:
                current_app.logger.exception(
                    "Permission verification failed."
                )

                return _error(
                    "Unable to verify permissions.",
                    500
                )

            return function(*args, **kwargs)

        return decorated

    return decorator
