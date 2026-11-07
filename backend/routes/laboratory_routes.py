
from flask import Blueprint, request, jsonify, g

from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required
from ..services.laboratory_service import LaboratoryService


laboratory_bp = Blueprint(
    "laboratory",
    __name__,
    url_prefix="/api/laboratory"
)


def success(data=None, message="Success", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "error": message
    }), status


def current_hospital():
    hospital_id = getattr(g, "current_hospital_id", None)

    if not hospital_id:
        raise ValueError("Hospital context is unavailable")

    return hospital_id


def current_user():
    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        user_id = user.get("id") or user.get("profile_id")
    else:
        user_id = getattr(user, "id", None)

    user_id = user_id or getattr(g, "current_user_id", None)

    if not user_id:
        raise ValueError("Authenticated user could not be identified")

    return user_id


def request_data():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ValueError("Request body must be a valid JSON object")

    return data


@laboratory_bp.route("/requests", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def list_requests():
    try:
        hospital_id = current_hospital()

        patient_id = request.args.get("patient_id")
        request_status = request.args.get("status")
        limit = request.args.get("limit", 50)
        offset = request.args.get("offset", 0)

        records = LaboratoryService.list_requests(
            hospital_id=hospital_id,
            patient_id=patient_id,
            request_status=request_status,
            limit=limit,
            offset=offset
        )

        return success(
            records,
            "Laboratory requests retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error))

    except Exception:
        return failure(
            "Unable to retrieve laboratory requests",
            500
        )


@laboratory_bp.route("/requests/<request_id>", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def get_request(request_id):
    try:
        record = LaboratoryService.get_request(
            request_id=request_id,
            hospital_id=current_hospital()
        )

        if not record:
            return failure(
                "Laboratory request not found",
                404
            )

        return success(
            record,
            "Laboratory request retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error))

    except Exception:
        return failure(
            "Unable to retrieve laboratory request",
            500
        )


@laboratory_bp.route("/requests", methods=["POST"])
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def create_request():
    try:
        data = request_data()

        record = LaboratoryService.create_request(
            hospital_id=current_hospital(),
            requested_by=current_user(),
            data=data
        )

        return success(
            record,
            "Laboratory test request created successfully",
            201
        )

    except ValueError as error:
        return failure(str(error))

    except Exception:
        return failure(
            "Unable to create laboratory request",
            500
        )


@laboratory_bp.route(
    "/requests/<request_id>/results",
    methods=["POST"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def record_results(request_id):
    try:
        data = request_data()

        result = LaboratoryService.record_results(
            hospital_id=current_hospital(),
            request_id=request_id,
            recorded_by=current_user(),
            data=data
        )

        return success(
            result,
            "Laboratory results recorded successfully",
            201
        )

    except ValueError as error:
        return failure(str(error))

    except Exception:
        return failure(
            "Unable to record laboratory results",
            500
        )


@laboratory_bp.route(
    "/requests/<request_id>/status",
    methods=["PATCH"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def update_request_status(request_id):
    try:
        data = request_data()
        status = data.get("status")

        if not status:
            return failure("Request status is required")

        result = LaboratoryService.update_request_status(
            hospital_id=current_hospital(),
            request_id=request_id,
            status=status,
            updated_by=current_user()
        )

        return success(
            result,
            "Laboratory request status updated successfully"
        )

    except ValueError as error:
        return failure(str(error))

    except Exception:
        return failure(
            "Unable to update laboratory request status",
            500
        )


@laboratory_bp.route(
    "/requests/<request_id>/results",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def get_results(request_id):
    try:
        results = LaboratoryService.get_results(
            hospital_id=current_hospital(),
            request_id=request_id
        )

        return success(
            results,
            "Laboratory results retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error))

    except Exception:
        return failure(
            "Unable to retrieve laboratory results",
            500
        )

