
from functools import wraps
from flask import jsonify, g, current_app
from ..extensions import get_supabase_admin


def permission_required(permission_name):
    def decorator(function):
        @wraps(function)
        def decorated(*args, **kwargs):
            user = getattr(g, "current_user", None)

            if not user:
                return jsonify({
                    "error": "Authentication required"
                }), 401

            hospital_id = getattr(g, "current_hospital_id", None)

            if not hospital_id:
                return jsonify({
                    "error": "Hospital context is required"
                }), 400

            try:
                supabase_admin = get_supabase_admin()

                memberships = (
                    supabase_admin
                    .table("hospital_memberships")
                    .select("id, role_id")
                    .eq("user_id", user.id)
                    .eq("hospital_id", hospital_id)
                    .eq("membership_status", "active")
                    .execute()
                )

                if not memberships.data:
                    return jsonify({
                        "error": "No active hospital membership"
                    }), 403

                role_ids = list({
                    membership["role_id"]
                    for membership in memberships.data
                })

                assignments = (
                    supabase_admin
                    .table("role_permissions")
                    .select("role_id, permission_id")
                    .in_("role_id", role_ids)
                    .execute()
                )

                permission_ids = list({
                    item["permission_id"]
                    for item in (assignments.data or [])
                })

                if not permission_ids:
                    return jsonify({
                        "error": "You do not have permission to perform this action"
                    }), 403

                permissions = (
                    supabase_admin
                    .table("permissions")
                    .select("name")
                    .in_("id", permission_ids)
                    .execute()
                )

                available = [
                    item["name"]
                    for item in (permissions.data or [])
                ]

                if permission_name not in available:
                    return jsonify({
                        "error": "You do not have permission to perform this action"
                    }), 403

            except Exception:
                current_app.logger.exception("Permission verification failed")
                return jsonify({
                    "error": "Unable to verify permissions"
                }), 500

            return function(*args, **kwargs)

        return decorated
    return decorator
