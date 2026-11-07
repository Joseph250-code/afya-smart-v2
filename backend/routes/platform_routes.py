
from flask import Blueprint, current_app, g, jsonify, request

from ..middleware.authentication import authentication_required
from ..middleware.platform_admin_middleware import platform_admin_required
from ..services.platform_service import PlatformService
from ..services.demo_seed_service import DemoSeedService
from ..services.demo_patient_seed_service import DemoPatientSeedService


platform_bp = Blueprint("platform", __name__)


def _error(message, status_code=400):
    return jsonify({
        "success": False,
        "message": message,
    }), status_code


def _success(
    data=None,
    message="Request completed successfully",
    status_code=200,
):
    payload = {
        "success": True,
        "message": message,
    }

    if data is not None:
        payload["data"] = data

    return jsonify(payload), status_code


@platform_bp.get("/hospitals")
@authentication_required
@platform_admin_required
def list_platform_hospitals():
    try:
        status = request.args.get("status")

        if status and status not in {
            "pending",
            "active",
            "suspended",
            "rejected",
        }:
            return _error("Invalid hospital status filter.", 422)

        return _success(
            PlatformService.list_hospitals(status=status),
            "Hospitals retrieved successfully",
        )

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve platform hospitals."
        )
        return _error("Unable to retrieve hospitals.", 500)


@platform_bp.patch("/hospitals/<string:hospital_id>/status")
@authentication_required
@platform_admin_required
def update_platform_hospital_status(hospital_id):
    data = request.get_json(silent=True) or {}
    status = data.get("status")

    if status not in {
        "pending",
        "active",
        "suspended",
        "rejected",
    }:
        return _error(
            "Status must be pending, active, suspended or rejected.",
            422,
        )

    try:
        result = PlatformService.update_hospital_status(
            hospital_id=hospital_id,
            status=status,
            actor_id=g.current_user_id,
        )

        return _success(
            result,
            "Hospital status updated successfully",
        )

    except ValueError as exc:
        return _error(
            str(exc),
            404 if "not found" in str(exc).lower() else 400,
        )

    except Exception:
        current_app.logger.exception(
            "Unable to update hospital status."
        )
        return _error("Unable to update hospital status.", 500)


@platform_bp.get("/administrators")
@authentication_required
@platform_admin_required
def list_platform_administrators():
    try:
        return _success(
            PlatformService.list_platform_admins(),
            "Platform administrators retrieved successfully",
        )

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve platform administrators."
        )
        return _error(
            "Unable to retrieve platform administrators.",
            500,
        )


@platform_bp.post("/administrators")
@authentication_required
@platform_admin_required
def assign_platform_administrator():
    data = request.get_json(silent=True) or {}
    profile_id = data.get("profile_id")

    if not profile_id:
        return _error("profile_id is required.", 422)

    try:
        result = PlatformService.assign_platform_admin(
            profile_id=profile_id,
            actor_id=g.current_user_id,
            access_token=g.access_token,
        )

        return _success(
            result,
            "Platform administrator assigned successfully",
            201,
        )

    except ValueError as exc:
        return _error(str(exc), 400)

    except Exception:
        current_app.logger.exception(
            "Unable to assign platform administrator."
        )
        return _error(
            "Unable to assign platform administrator.",
            500,
        )


@platform_bp.delete("/administrators/<string:profile_id>")
@authentication_required
@platform_admin_required
def revoke_platform_administrator(profile_id):
    try:
        result = PlatformService.revoke_platform_admin(
            profile_id=profile_id,
            actor_id=g.current_user_id,
            access_token=g.access_token,
        )

        return _success(
            result,
            "Platform administrator access revoked successfully",
        )

    except ValueError as exc:
        return _error(str(exc), 400)

    except Exception:
        current_app.logger.exception(
            "Unable to revoke platform administrator."
        )
        return _error(
            "Unable to revoke platform administrator.",
            500,
        )


@platform_bp.post("/demo/seed-staff")
@authentication_required
@platform_admin_required
def seed_demo_staff():
    try:
        result = DemoSeedService.seed_staff()

        response = _success(
            result,
            "Demo staff seeding completed successfully",
        )

        response[0].headers["Cache-Control"] = "no-store"
        return response

    except ValueError as exc:
        return _error(str(exc), 400)

    except Exception:
        current_app.logger.exception(
            "Demo staff seeding failed."
        )
        return _error(
            "Demo staff seeding failed. Check backend logs.",
            500,
        )


@platform_bp.post("/demo/seed-patients")
@authentication_required
@platform_admin_required
def seed_demo_patients():
    """
    Seed fictional demonstration patients.

    Restricted to authenticated Platform Administrators.
    Does not return passwords or authentication credentials.
    """

    try:
        result = DemoPatientSeedService.seed_patients()

        response = _success(
            result,
            "Demo patient seeding completed successfully",
        )

        response[0].headers["Cache-Control"] = "no-store"
        return response

    except ValueError as exc:
        return _error(str(exc), 400)

    except Exception:
        current_app.logger.exception(
            "Demo patient seeding failed."
        )
        return _error(
            "Demo patient seeding failed. Check backend logs.",
            500,
        )
