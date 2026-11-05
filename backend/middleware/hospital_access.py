
from functools import wraps
from flask import request, jsonify, g
from extensions import supabase_admin


def hospital_access_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):
        user = getattr(g, "current_user", None)

        if not user:
            return jsonify({
                "error": "Authentication required"
            }), 401

        hospital_id = (
            request.view_args.get("hospital_id")
            if request.view_args
            else None
        ) or request.headers.get("X-Hospital-ID")

        if not hospital_id:
            return jsonify({
                "error": "Hospital ID is required"
            }), 400

        try:
            membership = (
                supabase_admin
                .table("hospital_memberships")
                .select("id, hospital_id, role_id, membership_status")
                .eq("user_id", user.id)
                .eq("hospital_id", hospital_id)
                .eq("membership_status", "active")
                .maybe_single()
                .execute()
            )

            if not membership.data:
                return jsonify({
                    "error": "You do not have active access to this hospital"
                }), 403

            g.current_membership = membership.data
            g.current_hospital_id = hospital_id

        except Exception:
            return jsonify({
                "error": "Unable to verify hospital access"
            }), 500

        return function(*args, **kwargs)

    return decorated

