from functools import wraps

from flask import jsonify, g, current_app

from ..extensions import get_supabase_admin


def permission_required(permission_code):
    def decorator(function):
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

            hospital_id = getattr(
                g,
                "current_hospital_id",
                None
            )

            if not hospital_id:
                return jsonify({
                    "success": False,
                    "message": "Hospital context is required"
                }), 400

            memberships = getattr(
                g,
                "current_memberships",
                []
            )

            if not memberships:
                return jsonify({
                    "success": False,
                    "message": "No active hospital membership"
                }), 403

            try:
                role_ids = list({
                    membership["role_id"]
                    for membership in memberships
                    if membership.get("role_id")
                })

                if not role_ids:
                    return jsonify({
                        "success": False,
                        "message": "No assigned hospital role"
                    }), 403

                supabase_admin = get_supabase_admin()

                assignments_response = (
                    supabase_admin
                    .table("role_permissions")
                    .select("permission_id")
                    .in_("role_id", role_ids)
                    .execute()
                )

                assignments = (
                    assignments_response.data or []
                )

                permission_ids = list({
                    assignment["permission_id"]
                    for assignment in assignments
                    if assignment.get("permission_id")
                })

                if not permission_ids:
                    return jsonify({
                        "success": False,
                        "message": (
                            "You do not have permission "
                            "to perform this action"
                        )
                    }), 403

                permissions_response = (
                    supabase_admin
                    .table("permissions")
                    .select("code")
                    .in_("id", permission_ids)
                    .execute()
                )

                available_permissions = {
                    permission["code"]
                    for permission in (
                        permissions_response.data or []
                    )
                    if permission.get("code")
                }

                if permission_code not in available_permissions:
                    return jsonify({
                        "success": False,
                        "message": (
                            "You do not have permission "
                            "to perform this action"
                        )
                    }), 403

                g.current_role_ids = role_ids

            except Exception:
                current_app.logger.exception(
                    "Permission verification failed"
                )

                return jsonify({
                    "success": False,
                    "message": "Unable to verify permissions"
                }), 500

            return function(*args, **kwargs)

        return decorated

    return decorator
