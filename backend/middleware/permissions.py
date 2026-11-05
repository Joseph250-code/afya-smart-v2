
from functools import wraps
from flask import jsonify, g
from extensions import supabase_admin


def permission_required(permission_name):
    def decorator(function):
        @wraps(function)
        def decorated(*args, **kwargs):
            user = getattr(g, "current_user", None)

            if not user:
                return jsonify({
                    "error": "Authentication required"
                }), 401

            try:
                memberships = (
                    supabase_admin
                    .table("hospital_memberships")
                    .select("id, role_id, membership_status")
                    .eq("user_id", user.id)
                    .eq("membership_status", "active")
                    .execute()
                )

                if not memberships.data:
                    return jsonify({
                        "error": "No active hospital membership"
                    }), 403

                role_ids = [
                    membership["role_id"]
                    for membership in memberships.data
                ]

                assignments = (
                    supabase_admin
                    .table("role_permissions")
                    .select("role_id, permission_id")
                    .in_("role_id", role_ids)
                    .execute()
                )

                permission_ids = [
                    item["permission_id"]
                    for item in (assignments.data or [])
                ]

                permissions = (
                    supabase_admin
                    .table("permissions")
                    .select("*")
                    .in_("id", permission_ids)
                    .execute()
                )

                available = [
                    item.get("name") or item.get("permission_name")
                    for item in (permissions.data or [])
                ]

                if permission_name not in available:
                    return jsonify({
                        "error": "You do not have permission to perform this action"
                    }), 403

            except Exception:
                return jsonify({
                    "error": "Unable to verify permissions"
                }), 500

            return function(*args, **kwargs)

        return decorated
    return decorator

