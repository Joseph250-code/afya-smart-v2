
from flask import Blueprint, jsonify, request, g, current_app

from ..services.platform_service import PlatformService
from ..middleware.authentication import authentication_required
from ..middleware.platform_admin_middleware import (
    platform_admin_required
)


platform_bp = Blueprint("platform", __name__)


def error(message, status=400):
    return jsonify({
        "success": False,
        "message": message
    }), status


def success(data=None, message="Success", status=200):
    payload = {
        "success": True,
        "message": message
    }

    if data is not None:
        payload["data"] = data

    return jsonify(payload), status


def body():
    return request.get_json(silent=True) or {}


@platform_bp.route("/hospitals", methods=["GET"])
@authentication_required
@platform_admin_required
def list_hospitals():
    status_filter = request.args.get("status")

    allowed_statuses = {
        None,
        "pending",
        "active",
        "suspended",
        "rejected"
    }

    if status_filter not in allowed_statuses:
        return error("Invalid hospital status filter.")

    try:
        result = PlatformService.list_hospitals(
            status=status_filter
        )

        return success(result or [])
    except Exception:
        current_app.logger.exception(
            "Platform hospital listing failed."
        )
        return error(
            "Unable to retrieve hospitals.",
            500
        )


@platform_bp.route(
    "/hospitals/<hospital_id>/status",
    methods=["PATCH"]
)
@authentication_required
@platform_admin_required
def update_hospital_status(hospital_id):
    data = body()
    new_status = data.get("status")

    allowed_statuses = {
        "pending",
        "active",
        "suspended",
        "rejected"
    }

    if new_status not in allowed_statuses:
        return error(
            "Status must be pending, active, suspended or rejected."
        )

    try:
        result = PlatformService.update_hospital_status(
            hospital_id=hospital_id,
            status=new_status,
            actor_id=g.current_user_id
        )

        return success(
            result,
            "Hospital status updated."
        )
    except ValueError as exc:
        return error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Platform hospital status update failed."
        )
        return error(
            "Unable to update hospital status.",
            500
        )


@platform_bp.route(
    "/administrators",
    methods=["GET"]
)
@authentication_required
@platform_admin_required
def list_platform_administrators():
    try:
        result = PlatformService.list_platform_admins()

        return success(result or [])
    except Exception:
        current_app.logger.exception(
            "Platform administrator listing failed."
        )
        return error(
            "Unable to retrieve platform administrators.",
            500
        )


@platform_bp.route(
    "/administrators",
    methods=["POST"]
)
@authentication_required
@platform_admin_required
def assign_platform_administrator():
    data = body()
    profile_id = data.get("profile_id")

    if not profile_id:
        return error("profile_id is required.")

    try:
        result = PlatformService.assign_platform_admin(
            profile_id=profile_id,
            actor_id=g.current_user_id
        )

        return success(
            result,
            "Platform administrator assigned.",
            201
        )
    except ValueError as exc:
        return error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Platform administrator assignment failed."
        )
        return error(
            "Unable to assign platform administrator.",
            500
        )


@platform_bp.route(
    "/administrators/<profile_id>",
    methods=["DELETE"]
)
@authentication_required
@platform_admin_required
def revoke_platform_administrator(profile_id):
    if profile_id == g.current_user_id:
        return error(
            "You cannot revoke your own platform administrator access."
        )

    try:
        result = PlatformService.revoke_platform_admin(
            profile_id=profile_id,
            actor_id=g.current_user_id
        )

        return success(
            result,
            "Platform administrator access revoked."
        )
    except ValueError as exc:
        return error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Platform administrator revocation failed."
        )
        return error(
            "Unable to revoke platform administrator access.",
            500
        )
