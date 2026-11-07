
import os

from flask import Blueprint, current_app, g, jsonify, request

from ..middleware.authentication import authentication_required
from ..middleware.platform_admin_middleware import platform_admin_required
from ..services.platform_service import PlatformService
from ..services.demo_seed_service import DemoSeedService
from ..services.demo_patient_seed_service import DemoPatientSeedService
from ..extensions import get_supabase_admin


platform_bp = Blueprint("platform", __name__)


DEMO_HOSPITAL_ID = "fc037417-2a6e-4429-9364-ca3729d5cb05"
PLATFORM_ADMIN_ID = "16d98d51-27f9-400a-a372-78d606b7f97a"
DEMO_EMAIL_DOMAIN = "@afyasmart.test"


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


@platform_bp.post("/demo/reset-test-passwords")
@authentication_required
@platform_admin_required
def reset_demo_test_passwords():
    """
    TEMPORARY DEVELOPMENT ENDPOINT.

    Resets passwords for fictional demo accounts belonging
    to Afya Smart Demo Hospital.

    Only accounts using @afyasmart.test are eligible.
    The Platform Administrator is excluded.
    """

    test_password = os.getenv("DEMO_TEST_PASSWORD")

    if not test_password or len(test_password) < 8:
        return _error(
            "DEMO_TEST_PASSWORD must be configured in the backend environment.",
            500,
        )

    try:
        admin = get_supabase_admin()

        memberships = (
            admin.table("hospital_memberships")
            .select("user_id")
            .eq("hospital_id", DEMO_HOSPITAL_ID)
            .execute()
        )

        user_ids = {
            row["user_id"]
            for row in (memberships.data or [])
            if row.get("user_id")
            and row["user_id"] != PLATFORM_ADMIN_ID
        }

        updated_accounts = 0
        skipped_accounts = 0
        failed_accounts = 0

        for user_id in user_ids:
            try:
                user_response = admin.auth.admin.get_user_by_id(
                    user_id
                )

                user = user_response.user

                if (
                    not user
                    or not user.email
                    or not user.email.lower().endswith(
                        DEMO_EMAIL_DOMAIN
                    )
                ):
                    skipped_accounts += 1
                    continue

                admin.auth.admin.update_user_by_id(
                    user_id,
                    {"password": test_password},
                )

                updated_accounts += 1

            except Exception:
                failed_accounts += 1
                current_app.logger.exception(
                    "Unable to reset one demo account password."
                )

        response = _success(
            {
                "updated_accounts": updated_accounts,
                "skipped_accounts": skipped_accounts,
                "failed_accounts": failed_accounts,
            },
            "Demo account password reset completed.",
        )

        response[0].headers["Cache-Control"] = "no-store"
        response[0].headers["Pragma"] = "no-cache"

        return response

    except Exception:
        current_app.logger.exception(
            "Demo account password reset failed."
        )
        return _error(
            "Unable to reset demo account passwords.",
            500,
        )
