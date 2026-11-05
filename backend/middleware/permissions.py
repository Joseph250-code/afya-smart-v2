
from functools import wraps

from flask import jsonify, g, current_app

from ..extensions import get_supabase_admin


def permission_required(permission_code):
    def decorator(function):
        @wraps(function)
        def decorated(*args, **kwargs):
            user = getattr(g, "current_user", None)

            if not user:
                return jsonify({
                    "error": "Authentication required"
                }), 401

            hospital_id = getattr(
                g,
                "current_hospital_id",
                None
            )

            if not hospital_id:
                return jsonify({
                    "error": "Hospital context is required"
                }), 400

            try:
                supabase_admin = get_supabase_admin()

                memberships_response = (
                    supabase_admin
                    .table("hospital_memberships")
                    .select("id, role_id")
                    .eq("user_id", user.id)
                    .eq("hospital_id", hospital_id)
                    .eq("membership_status", "active")
                    .execute()
                )

                memberships = memberships_response.data or []

                if not memberships:
                    return jsonify({
                        "error": "No active hospital membership"
                    }), 403

                role_ids = list({
                    membership["role_id"]
                    for membership in memberships
                    if membership.get("role_id")
                })

                if not role_ids:
                    return jsonify({
                        "error": "No assigned hospital role"
                    }), 403

                assignments_response = (
                    supabase_admin
                    .table("role_permissions")
                    .select("permission_id")
                    .in_("role_id", role_ids)
                    .execute()
                )

                assignments = assignments_response.data or []

                permission_ids = list({
                    assignment["permission_id"]
                    for assignment in assignments
                    if assignment.get("permission_id")
                })

                if not permission_ids:
                    return jsonify({
                        "error": "You do not have permission to perform this action"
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
                        "error": "You do not have permission to perform this action"
                    }), 403

                g.current_memberships = memberships
                g.current_membership = memberships[0]

            except Exception:
                current_app.logger.exception(
                    "Permission verification failed"
                )

                return jsonify({
                    "error": "Unable to verify permissions"
                }), 500

            return function(*args, **kwargs)

        return decorated

    return decorator
