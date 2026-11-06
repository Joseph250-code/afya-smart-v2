
from flask import Blueprint, jsonify, request, g

from ..services.hospital_service import HospitalService
from ..middleware.auth_middleware import authentication_required
from ..middleware.hospital_middleware import hospital_access_required
from ..middleware.permission_middleware import permission_required


hospital_bp = Blueprint("hospitals", __name__, url_prefix="/api/hospitals")


def _user_id():
    value = getattr(g, "current_user_id", None)

    if value:
        return value

    value = getattr(g, "user_id", None)

    if value:
        return value

    current_user = getattr(g, "current_user", None)

    if isinstance(current_user, dict):
        return current_user.get("id") or current_user.get("user_id")

    if current_user:
        return getattr(current_user, "id", None) or getattr(
            current_user, "user_id", None
        )

    return None


def _error(message, status=400):
    return jsonify({
        "success": False,
        "message": message
    }), status


def _success(data=None, message="Operation completed successfully", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def _handle_error(error):
    if isinstance(error, PermissionError):
        return _error(str(error), 403)

    if isinstance(error, ValueError):
        return _error(str(error), 400)

    return _error("An unexpected error occurred", 500)


def _request_data():
    data = request.get_json(silent=True)

    if data is None:
        return {}

    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object")

    return data


def _pagination():
    try:
        limit = int(request.args.get("limit", 20))
        offset = int(request.args.get("offset", 0))
    except (TypeError, ValueError):
        raise ValueError("Invalid pagination parameters")

    if limit < 1 or limit > 100 or offset < 0:
        raise ValueError("Pagination values are outside the allowed range")

    return limit, offset


@hospital_bp.route("", methods=["POST"])
@authentication_required
def register_hospital():
    try:
        result = HospitalService.register_hospital(
            _request_data(),
            _user_id()
        )

        return _success(
            result,
            "Hospital registration submitted for approval",
            201
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("", methods=["GET"])
@authentication_required
def list_hospitals():
    try:
        limit, offset = _pagination()

        hospitals = HospitalService.list_hospitals(
            requester_id=_user_id(),
            status=request.args.get("status"),
            county=request.args.get("county"),
            limit=limit,
            offset=offset
        )

        return _success(hospitals, "Hospitals retrieved successfully")

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>", methods=["GET"])
@authentication_required
def get_hospital(hospital_id):
    try:
        hospital = HospitalService.get_hospital(
            hospital_id,
            _user_id()
        )

        return _success(hospital, "Hospital retrieved successfully")

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>", methods=["PATCH"])
@authentication_required
@hospital_access_required
@permission_required("hospital.manage")
def update_hospital(hospital_id):
    try:
        hospital = HospitalService.update_hospital(
            hospital_id,
            _request_data(),
            _user_id()
        )

        return _success(hospital, "Hospital updated successfully")

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>/review", methods=["POST"])
@authentication_required
def review_hospital(hospital_id):
    try:
        data = _request_data()

        hospital = HospitalService.review_hospital(
            hospital_id,
            data.get("action"),
            _user_id()
        )

        return _success(
            hospital,
            "Hospital status updated successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>/memberships", methods=["POST"])
@authentication_required
def request_membership(hospital_id):
    try:
        data = _request_data()

        membership = HospitalService.request_membership(
            hospital_id,
            _user_id(),
            data.get("role_code")
        )

        return _success(
            membership,
            "Hospital membership request submitted",
            201
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>/memberships", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("hospital.staff.manage")
def list_memberships(hospital_id):
    try:
        limit, offset = _pagination()

        memberships = HospitalService.list_memberships(
            hospital_id=hospital_id,
            requester_id=_user_id(),
            status=request.args.get("status"),
            role_code=request.args.get("role_code"),
            limit=limit,
            offset=offset
        )

        return _success(
            memberships,
            "Hospital memberships retrieved successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/memberships/<membership_id>/review", methods=["POST"])
@authentication_required
def review_membership(membership_id):
    try:
        data = _request_data()

        membership = HospitalService.review_membership(
            membership_id,
            data.get("action"),
            _user_id()
        )

        return _success(
            membership,
            "Membership status updated successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/memberships/<membership_id>/primary", methods=["PATCH"])
@authentication_required
def set_primary_membership(membership_id):
    try:
        membership = HospitalService.set_primary_membership(
            membership_id,
            _user_id()
        )

        return _success(
            membership,
            "Primary hospital membership updated successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/memberships/<membership_id>", methods=["DELETE"])
@authentication_required
def remove_membership(membership_id):
    try:
        removed = HospitalService.remove_membership(
            membership_id,
            _user_id()
        )

        return _success(
            {"removed": removed},
            "Hospital membership removed successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>/departments", methods=["POST"])
@authentication_required
@hospital_access_required
@permission_required("hospital.departments.manage")
def create_department(hospital_id):
    try:
        department = HospitalService.create_department(
            hospital_id,
            _request_data(),
            _user_id()
        )

        return _success(
            department,
            "Department created successfully",
            201
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/<hospital_id>/departments", methods=["GET"])
@authentication_required
@hospital_access_required
def list_departments(hospital_id):
    try:
        limit, offset = _pagination()

        departments = HospitalService.list_departments(
            hospital_id=hospital_id,
            requester_id=_user_id(),
            status=request.args.get("status"),
            limit=limit,
            offset=offset
        )

        return _success(
            departments,
            "Departments retrieved successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/departments/<department_id>", methods=["PATCH"])
@authentication_required
def update_department(department_id):
    try:
        department = HospitalService.update_department(
            department_id,
            _request_data(),
            _user_id()
        )

        return _success(
            department,
            "Department updated successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/departments/<department_id>", methods=["DELETE"])
@authentication_required
def delete_department(department_id):
    try:
        deleted = HospitalService.delete_department(
            department_id,
            _user_id()
        )

        return _success(
            {"deleted": deleted},
            "Department deleted successfully"
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/platform-admins", methods=["POST"])
@authentication_required
def assign_platform_admin():
    try:
        data = _request_data()

        assignment = HospitalService.assign_platform_admin(
            data.get("profile_id"),
            _user_id()
        )

        return _success(
            assignment,
            "Platform administrator assigned successfully",
            201
        )

    except Exception as error:
        return _handle_error(error)


@hospital_bp.route("/platform-admins/<profile_id>", methods=["DELETE"])
@authentication_required
def remove_platform_admin(profile_id):
    try:
        removed = HospitalService.remove_platform_admin(
            profile_id,
            _user_id()
        )

        return _success(
            {"removed": removed},
            "Platform administrator access removed successfully"
        )

    except Exception as error:
        return _handle_error(error)

