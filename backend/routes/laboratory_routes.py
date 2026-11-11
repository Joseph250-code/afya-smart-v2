from flask import Blueprint, request, jsonify, g, current_app

from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required
from ..services.laboratory_service import LaboratoryService


laboratory_bp = Blueprint("laboratory", __name__)


def success(data=None, message="Success", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "error": str(message)
    }), status


def current_hospital():
    hospital_id = getattr(
        g,
        "current_hospital_id",
        None
    )

    if not hospital_id:
        raise ValueError(
            "Hospital context is unavailable"
        )

    return hospital_id


def current_user():
    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        user_id = (
            user.get("id")
            or user.get("profile_id")
        )
    else:
        user_id = (
            getattr(user, "id", None)
            or getattr(user, "profile_id", None)
        )

    user_id = (
        user_id
        or getattr(g, "current_user_id", None)
    )

    if not user_id:
        raise ValueError(
            "Authenticated user could not be identified"
        )

    return user_id


def is_patient():
    return (
        getattr(g, "current_access_type", None)
        == "patient"
    )


def current_patient_id():
    patient = getattr(
        g,
        "current_patient",
        None
    )

    if not isinstance(patient, dict):
        return None

    if str(patient.get("profile_id")) != str(current_user()):
        return None

    if str(patient.get("hospital_id")) != str(current_hospital()):
        return None

    if patient.get("patient_status") != "active":
        return None

    return patient.get("id")


def request_data():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ValueError(
            "Request body must be a valid JSON object"
        )

    return data


def _patient_owns_request(record):
    patient_id = current_patient_id()

    return bool(
        patient_id
        and isinstance(record, dict)
        and str(record.get("patient_id")) == str(patient_id)
    )


def _patient_access_id():
    if not is_patient():
        return None

    patient_id = current_patient_id()

    if not patient_id:
        raise ValueError(
            "Active patient registration is required."
        )

    return patient_id


# --------------------------------------------------
# LABORATORY RESULTS
# --------------------------------------------------

@laboratory_bp.route(
    "/results",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.view")
def list_results():
    """
    Retrieve laboratory results for the current hospital.

    Staff:
        Can retrieve results belonging to their hospital,
        including results awaiting review, provided they
        have laboratory.view permission.

    Patients:
        Can retrieve only their own results.
        Results awaiting review are hidden.
    """

    try:
        patient_id = _patient_access_id()

        results = LaboratoryService.list_results(
            hospital_id=current_hospital(),
            patient_id=patient_id,
            include_pending_review=not is_patient(),
            limit=request.args.get("limit", 50),
            offset=request.args.get("offset", 0)
        )

        return success(
            results,
            "Laboratory results retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory results listing failed."
        )

        return failure(
            "Unable to retrieve laboratory results",
            500
        )


# --------------------------------------------------
# LABORATORY REQUESTS
# --------------------------------------------------

@laboratory_bp.route(
    "/requests",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.view")
def list_requests():
    try:
        patient_id = _patient_access_id()

        if not is_patient():
            patient_id = request.args.get("patient_id")

        records = LaboratoryService.list_requests(
            hospital_id=current_hospital(),
            patient_id=patient_id,
            request_status=request.args.get("status"),
            limit=request.args.get("limit", 50),
            offset=request.args.get("offset", 0)
        )

        return success(
            records,
            "Laboratory requests retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory request listing failed."
        )

        return failure(
            "Unable to retrieve laboratory requests",
            500
        )


@laboratory_bp.route(
    "/requests/<request_id>",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.view")
def get_request(request_id):
    try:
        record = LaboratoryService.get_request(
            request_id=request_id,
            hospital_id=current_hospital(),
            include_pending_review=not is_patient()
        )

        if not record:
            return failure(
                "Laboratory request not found",
                404
            )

        if is_patient() and not _patient_owns_request(record):
            return failure(
                "Laboratory request not found",
                404
            )

        return success(
            record,
            "Laboratory request retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory request retrieval failed."
        )

        return failure(
            "Unable to retrieve laboratory request",
            500
        )


@laboratory_bp.route(
    "/requests",
    methods=["POST"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.create")
def create_request():
    try:
        if is_patient():
            return failure(
                "Patient accounts cannot create laboratory requests.",
                403
            )

        record = LaboratoryService.create_request(
            hospital_id=current_hospital(),
            requested_by=current_user(),
            data=request_data()
        )

        return success(
            record,
            "Laboratory test request created successfully",
            201
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory request creation failed."
        )

        return failure(
            "Unable to create laboratory request",
            500
        )


# --------------------------------------------------
# RECORD LABORATORY RESULTS
# --------------------------------------------------

@laboratory_bp.route(
    "/requests/<request_id>/results",
    methods=["POST"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def record_results(request_id):
    try:
        if is_patient():
            return failure(
                "Patient accounts cannot record laboratory results.",
                403
            )

        result = LaboratoryService.record_results(
            hospital_id=current_hospital(),
            request_id=request_id,
            recorded_by=current_user(),
            data=request_data()
        )

        return success(
            result,
            (
                "Laboratory results recorded and submitted "
                "for review."
            ),
            201
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory result recording failed."
        )

        return failure(
            "Unable to record laboratory results",
            500
        )


# --------------------------------------------------
# REVIEW LABORATORY RESULTS
# --------------------------------------------------

@laboratory_bp.route(
    "/requests/<request_id>/results/<result_id>/review",
    methods=["PATCH"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def review_result(request_id, result_id):
    try:
        if is_patient():
            return failure(
                "Patient accounts cannot review laboratory results.",
                403
            )

        data = request_data()
        decision = data.get("result_status")

        if not decision:
            return failure(
                "A result review decision is required.",
                400
            )

        result = LaboratoryService.review_result(
            hospital_id=current_hospital(),
            request_id=request_id,
            result_id=result_id,
            reviewed_by=current_user(),
            result_status=decision
        )

        return success(
            result,
            "Laboratory result reviewed successfully."
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory result review failed."
        )

        return failure(
            "Unable to review laboratory result",
            500
        )


# --------------------------------------------------
# UPDATE REQUEST STATUS
# --------------------------------------------------

@laboratory_bp.route(
    "/requests/<request_id>/status",
    methods=["PATCH"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.manage")
def update_request_status(request_id):
    try:
        if is_patient():
            return failure(
                "Patient accounts cannot update laboratory request status.",
                403
            )

        data = request_data()
        status = data.get("status")

        if not status:
            return failure(
                "Request status is required",
                400
            )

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
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory request status update failed."
        )

        return failure(
            "Unable to update laboratory request status",
            500
        )


# --------------------------------------------------
# GET RESULTS FOR ONE REQUEST
# --------------------------------------------------

@laboratory_bp.route(
    "/requests/<request_id>/results",
    methods=["GET"]
)
@authentication_required
@hospital_access_required
@permission_required("laboratory.view")
def get_results(request_id):
    try:
        laboratory_request = LaboratoryService._get_request(
            request_id=request_id,
            hospital_id=current_hospital()
        )

        if not laboratory_request:
            return failure(
                "Laboratory request not found",
                404
            )

        if (
            is_patient()
            and not _patient_owns_request(laboratory_request)
        ):
            return failure(
                "Laboratory request not found",
                404
            )

        results = LaboratoryService.get_results(
            hospital_id=current_hospital(),
            request_id=request_id,
            include_pending_review=not is_patient()
        )

        return success(
            results,
            "Laboratory results retrieved successfully"
        )

    except ValueError as error:
        return failure(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Laboratory result retrieval failed."
        )

        return failure(
            "Unable to retrieve laboratory results",
            500
        )
