
from flask import Blueprint, g, jsonify, request, current_app

from backend.middleware.authentication import authentication_required
from backend.middleware.hospital_middleware import hospital_access_required
from backend.middleware.permissions import permission_required
from backend.extensions import get_supabase_admin

admin_bp = Blueprint("admin", __name__)


def _response_error(message, status_code):
    return jsonify({
        "success": False,
        "message": message,
    }), status_code


def _get_admin_client():
    client = get_supabase_admin()
    if client is None:
        raise RuntimeError("Supabase admin client is unavailable.")
    return client


def _get_json_body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return None
    return data


def _error_status(error):
    message = str(error).lower()

    if "permission" in message or "not authorized" in message:
        return 403

    if "not found" in message or "no rows" in message:
        return 404

    if "duplicate" in message or "already exists" in message:
        return 409

    return 500


@admin_bp.get("/health")
def admin_routes_health():
    """Public route-registration check. Does not expose database details."""
    return jsonify({
        "success": True,
        "module": "admin_routes",
    }), 200


@admin_bp.get("/dashboard")
@authentication_required
@hospital_access_required
@permission_required("hospital.dashboard.view")
def get_admin_dashboard():
    """
    Return basic statistics for the current hospital.

    The hospital context is established by hospital_access_required.
    All counts are scoped to that hospital.
    """
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        appointments = (
            client.table("appointments")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .execute()
        )

        patients = (
            client.table("patients")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .execute()
        )

        memberships = (
            client.table("hospital_memberships")
            .select("id", count="exact")
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .execute()
        )

        return jsonify({
            "success": True,
            "data": {
                "hospital_id": hospital_id,
                "appointments_count": appointments.count or 0,
                "patients_count": patients.count or 0,
                "active_staff_count": memberships.count or 0,
            },
        }), 200

    except Exception:
        current_app.logger.exception(
            "Failed to load hospital admin dashboard"
        )
        return _response_error(
            "Unable to load the hospital dashboard.",
            500,
        )


@admin_bp.get("/staff")
@authentication_required
@hospital_access_required
@permission_required("hospital.staff.manage")
def list_hospital_staff():
    """List staff memberships belonging only to the current hospital."""
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        result = (
            client.table("hospital_memberships")
            .select(
                "id, hospital_id, user_id, role_id, "
                "membership_status, created_at"
            )
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .execute()
        )

        return jsonify({
            "success": True,
            "data": result.data or [],
        }), 200

    except Exception:
        current_app.logger.exception("Failed to list hospital staff")
        return _response_error("Unable to load hospital staff.", 500)


@admin_bp.patch("/staff/<membership_id>/status")
@authentication_required
@hospital_access_required
@permission_required("hospital.staff.manage")
def update_hospital_staff_status(membership_id):
    """
    Activate or reject a staff membership.

    This endpoint does not change a user's platform administrator status.
    """
    data = _get_json_body()
    if data is None:
        return _response_error("A JSON request body is required.", 400)

    status = data.get("membership_status")
    allowed_statuses = {"active", "rejected"}

    if status not in allowed_statuses:
        return _response_error(
            "membership_status must be 'active' or 'rejected'.",
            400,
        )

    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        result = (
            client.table("hospital_memberships")
            .update({"membership_status": status})
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        if not result.data:
            return _response_error(
                "Membership not found in this hospital.",
                404,
            )

        return jsonify({
            "success": True,
            "message": "Staff membership updated.",
            "data": result.data[0],
        }), 200

    except Exception as error:
        current_app.logger.exception(
            "Failed to update hospital staff membership"
        )
        return _response_error(
            "Unable to update staff membership.",
            _error_status(error),
        )


@admin_bp.get("/audit-logs")
@authentication_required
@hospital_access_required
@permission_required("hospital.audit.view")
def list_hospital_audit_logs():
    """Read audit entries for the current hospital only."""
    try:
        client = _get_admin_client()
        hospital_id = g.current_hospital_id

        limit = request.args.get("limit", default=50, type=int)
        limit = max(1, min(limit or 50, 100))

        result = (
            client.table("audit_logs")
            .select(
                "id, hospital_id, actor_id, action, entity_type, "
                "entity_id, metadata, created_at"
            )
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )

        return jsonify({
            "success": True,
            "data": result.data or [],
        }), 200

    except Exception:
        current_app.logger.exception(
            "Failed to load hospital audit logs"
        )
        return _response_error(
            "Unable to load audit logs.",
            500,
        )

