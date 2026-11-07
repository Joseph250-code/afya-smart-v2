
from flask import Blueprint, jsonify, request, g

from ..middleware.authentication import authentication_required
from ..middleware.platform_admin_middleware import platform_admin_required
from ..services.platform_service import PlatformService


platform_bp = Blueprint("platform", __name__)


def _error(message, status_code=400):
    return jsonify({
        "success": False,
        "message": message
    }), status_code


def _success(data=None, message="Request completed successfully", status_code=200):
    response = {
        "success": True,
        "message": message
    }

    if data is not None:
        response["data"] = data

    return jsonify(response), status_code


@platform_bp.get("/hospitals")
@authentication_required
@platform_admin_required
def list_platform_hospitals():
    """List hospitals across the platform. Platform administrators only."""
    try:
        status = request.args.get("status")

        hospitals = PlatformService.list_hospitals(status=status)

        return _success(
            data=hospitals,
            message="Hospitals retrieved successfully"
        )
    except Exception as exc:
        return _error(str(exc), 500)


@platform_bp.patch("/hospitals/<string:hospital_id>/status")
@authentication_required
@platform_admin_required
def update_platform_hospital_status(hospital_id):
    """Change a hospital's platform status."""
    data = request.get_json(silent=True) or {}
    status = data.get("status")

    allowed_statuses = {
        "pending",
        "active",
        "suspended",
        "rejected"
    }

    if status not in allowed_statuses:
        return _error(
            "Status must be pending, active, suspended or rejected.",
            422
        )

    try:
        result = PlatformService.update_hospital_status(
            hospital_id=hospital_id,
            status=status,
            actor_id=g.current_user_id
        )

        return _success(
            data=result,
            message="Hospital status updated successfully"
        )
    except Exception as exc:
        return _error(str(exc), 400)


@platform_bp.get("/administrators")
@authentication_required
@platform_admin_required
def list_platform_administrators():
    """List users assigned as platform administrators."""
    try:
        administrators = PlatformService.list_platform_admins()

        return _success(
            data=administrators,
            message="Platform administrators retrieved successfully"
        )
    except Exception as exc:
        return _error(str(exc), 500)


@platform_bp.post("/administrators")
@authentication_required
@platform_admin_required
def assign_platform_administrator():
    """Assign a profile as a platform administrator using the user-scoped RPC."""
    data = request.get_json(silent=True) or {}
    profile_id = data.get("profile_id")

    if not profile_id:
        return _error("profile_id is required.", 422)

    try:
        result = PlatformService.assign_platform_admin(
            profile_id=profile_id,
            actor_id=g.current_user_id,
            access_token=g.access_token
        )

        return _success(
            data=result,
            message="Platform administrator assigned successfully",
            status_code=201
        )
    except Exception as exc:
        return _error(str(exc), 400)


@platform_bp.delete("/administrators/<string:profile_id>")
@authentication_required
@platform_admin_required
def revoke_platform_administrator(profile_id):
    """Revoke a platform administrator using the user-scoped RPC."""
    try:
        result = PlatformService.revoke_platform_admin(
            profile_id=profile_id,
            actor_id=g.current_user_id,
            access_token=g.access_token
        )

        return _success(
            data=result,
            message="Platform administrator access revoked successfully"
        )
    except Exception as exc:
        return _error(str(exc), 400)
