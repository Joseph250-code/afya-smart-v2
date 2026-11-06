
from flask import Blueprint, jsonify, request, g, current_app

from ..services.hospital_service import HospitalService
from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required
from ..middleware.hospital_middleware import hospital_access_required
from ..middleware.permissions import permission_required


hospital_bp = Blueprint("hospitals", __name__)


def response_error(message, status=400):
    return jsonify({
        "success": False,
        "message": message
    }), status


def response_success(data=None, message="Success", status=200):
    result = {
        "success": True,
        "message": message
    }

    if data is not None:
        result["data"] = data

    return jsonify(result), status


def request_data():
    return request.get_json(silent=True) or {}


@hospital_bp.route("/", methods=["POST"])
@authentication_required
def create_hospital():
    data = request_data()

    if not data.get("name"):
        return response_error("Hospital name is required.")

    try:
        result = HospitalService.create_hospital(
            data=data,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Hospital registration submitted.",
            201
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception("Hospital creation failed.")
        return response_error(
            "Unable to submit hospital registration.",
            500
        )


@hospital_bp.route("/", methods=["GET"])
@authentication_required
def list_my_hospitals():
    """
    Return only hospitals where the authenticated user has a membership.
    This deliberately does not call an unscoped list-all-hospitals method.
    """
    try:
        database = get_supabase_admin()

        if database is None:
            return response_error(
                "Hospital service is unavailable.",
                503
            )

        memberships = (
            database.table("hospital_memberships")
            .select("hospital_id,membership_status,is_primary,role_id")
            .eq("user_id", g.current_user_id)
            .execute()
        )

        membership_rows = memberships.data or []
        hospital_ids = list({
            row["hospital_id"]
            for row in membership_rows
            if row.get("hospital_id")
        })

        if not hospital_ids:
            return response_success(
                [],
                "No hospital memberships found."
            )

        hospitals = (
            database.table("hospitals")
            .select("*")
            .in_("id", hospital_ids)
            .execute()
        )

        membership_by_hospital = {
            row["hospital_id"]: row
            for row in membership_rows
        }

        results = []

        for hospital in hospitals.data or []:
            hospital_id = hospital.get("id")
            hospital["membership"] = membership_by_hospital.get(
                hospital_id
            )
            results.append(hospital)

        return response_success(results)

    except Exception:
        current_app.logger.exception(
            "Unable to list user hospital memberships."
        )
        return response_error(
            "Unable to retrieve your hospitals.",
            500
        )


@hospital_bp.route("/<hospital_id>", methods=["GET"])
@authentication_required
@hospital_access_required
def get_hospital(hospital_id):
    try:
        result = HospitalService.get_hospital(hospital_id)

        if not result:
            return response_error("Hospital not found.", 404)

        return response_success(result)
    except Exception:
        current_app.logger.exception("Hospital retrieval failed.")
        return response_error(
            "Unable to retrieve hospital details.",
            500
        )


@hospital_bp.route("/<hospital_id>", methods=["PATCH"])
@authentication_required
@hospital_access_required
@permission_required("hospital.settings.manage")
def update_hospital(hospital_id):
    data = request_data()

    try:
        result = HospitalService.update_hospital(
            hospital_id=hospital_id,
            data=data,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Hospital details updated."
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception("Hospital update failed.")
        return response_error(
            "Unable to update hospital details.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/memberships",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
@permission_required("hospital.staff.manage")
def list_memberships(hospital_id):
    try:
        result = HospitalService.list_memberships(hospital_id)

        return response_success(result or [])
    except Exception:
        current_app.logger.exception(
            "Hospital membership listing failed."
        )
        return response_error(
            "Unable to retrieve hospital memberships.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/memberships/<membership_id>/review",
    methods=["PATCH"]
)
@authentication_required
@hospital_access_required
@permission_required("hospital.staff.manage")
def review_membership(hospital_id, membership_id):
    data = request_data()
    decision = data.get("decision")

    if decision not in ("active", "rejected"):
        return response_error(
            "Decision must be 'active' or 'rejected'."
        )

    try:
        result = HospitalService.review_membership(
            hospital_id=hospital_id,
            membership_id=membership_id,
            decision=decision,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Membership review completed."
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Membership review failed."
        )
        return response_error(
            "Unable to review membership.",
            500
        )


@hospital_bp.route(
    "/memberships/<membership_id>/primary",
    methods=["PATCH"]
)
@authentication_required
def set_primary_membership(membership_id):
    try:
        result = HospitalService.set_primary_membership(
            membership_id=membership_id,
            user_id=g.current_user_id
        )

        return response_success(
            result,
            "Primary hospital membership updated."
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Primary membership update failed."
        )
        return response_error(
            "Unable to update primary membership.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/memberships/<membership_id>",
    methods=["DELETE"]
)
@authentication_required
@hospital_access_required
@permission_required("hospital.staff.manage")
def remove_membership(hospital_id, membership_id):
    try:
        result = HospitalService.remove_membership(
            membership_id=membership_id,
            hospital_id=hospital_id,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Membership removed."
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Membership removal failed."
        )
        return response_error(
            "Unable to remove membership.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/departments",
    methods=["POST"]
)
@authentication_required
@hospital_access_required
@permission_required("hospital.departments.manage")
def create_department(hospital_id):
    data = request_data()

    if not data.get("name"):
        return response_error("Department name is required.")

    try:
        result = HospitalService.create_department(
            hospital_id=hospital_id,
            data=data,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Department created.",
            201
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Department creation failed."
        )
        return response_error(
            "Unable to create department.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/departments",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
def list_departments(hospital_id):
    try:
        result = HospitalService.list_departments(hospital_id)

        return response_success(result or [])
    except Exception:
        current_app.logger.exception(
            "Department listing failed."
        )
        return response_error(
            "Unable to retrieve departments.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/departments/<department_id>",
    methods=["PATCH"]
)
@authentication_required
@hospital_access_required
@permission_required("hospital.departments.manage")
def update_department(hospital_id, department_id):
    data = request_data()

    try:
        result = HospitalService.update_department(
            department_id=department_id,
            data=data,
            hospital_id=hospital_id,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Department updated."
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Department update failed."
        )
        return response_error(
            "Unable to update department.",
            500
        )


@hospital_bp.route(
    "/<hospital_id>/departments/<department_id>",
    methods=["DELETE"]
)
@authentication_required
@hospital_access_required
@permission_required("hospital.departments.manage")
def delete_department(hospital_id, department_id):
    try:
        result = HospitalService.delete_department(
            department_id=department_id,
            hospital_id=hospital_id,
            actor_id=g.current_user_id
        )

        return response_success(
            result,
            "Department deleted."
        )
    except ValueError as exc:
        return response_error(str(exc), 400)
    except Exception:
        current_app.logger.exception(
            "Department deletion failed."
        )
        return response_error(
            "Unable to delete department.",
            500
        )
