
from flask import Blueprint, request, jsonify, g, current_app

from ..services.prescription_service import PrescriptionService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


prescription_bp = Blueprint("prescriptions", __name__)


def _current_user_id():
    user_id = getattr(g, "current_user_id", None)

    if user_id:
        return user_id

    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        user_id = user.get("id")
    elif user is not None:
        user_id = getattr(user, "id", None)

    if not user_id:
        raise ValueError(
            "Authenticated user could not be identified"
        )

    return user_id


def _request_data():
    data = request.get_json(silent=True)

    if data is None:
        return {}

    if not isinstance(data, dict):
        raise ValueError(
            "Request body must be a JSON object"
        )

    return data


def _is_patient():
    return getattr(g, "current_access_type", None) == "patient"


def _current_patient_id():
    patient = getattr(g, "current_patient", None)

    if not isinstance(patient, dict):
        return None

    if str(patient.get("profile_id")) != str(
        getattr(g, "current_user_id", None)
    ):
        return None

    if str(patient.get("hospital_id")) != str(g.current_hospital_id):
        return None

    if patient.get("patient_status") != "active":
        return None

    return patient.get("id")


def _patient_owns_prescription(prescription):
    patient_id = _current_patient_id()

    return bool(
        patient_id
        and isinstance(prescription, dict)
        and str(prescription.get("patient_id")) == str(patient_id)
    )


@prescription_bp.get("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("prescriptions.view")
def list_prescriptions():
    try:
        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        if _is_patient():
            patient_id = _current_patient_id()

            if not patient_id:
                return jsonify({
                    "error": "Active patient registration is required."
                }), 403

            # The patient cannot select another patient's records.
            requested_patient_id = patient_id

        else:
            requested_patient_id = request.args.get("patient_id")

        prescriptions = PrescriptionService.list_prescriptions(
            hospital_id=g.current_hospital_id,
            patient_id=requested_patient_id,
            prescription_status=request.args.get("status"),
            limit=limit,
            offset=offset,
        )

        if _is_patient():
            prescriptions = [
                prescription
                for prescription in prescriptions
                if _patient_owns_prescription(prescription)
            ]

        return jsonify({
            "prescriptions": prescriptions,
            "count": len(prescriptions),
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Prescription listing failed"
        )

        return jsonify({
            "error": "Unable to retrieve prescriptions"
        }), 500


@prescription_bp.get("/<prescription_id>")
@authentication_required
@hospital_access_required
@permission_required("prescriptions.view")
def get_prescription(prescription_id):
    try:
        prescription = PrescriptionService.get_prescription(
            prescription_id,
            g.current_hospital_id,
        )

        if not prescription:
            return jsonify({
                "error": "Prescription not found"
            }), 404

        if _is_patient() and not _patient_owns_prescription(prescription):
            return jsonify({
                "error": "Prescription not found"
            }), 404

        return jsonify({
            "prescription": prescription
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Prescription retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve prescription"
        }), 500


@prescription_bp.post("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("prescriptions.create")
def create_prescription():
    try:
        if _is_patient():
            return jsonify({
                "error": "Patient accounts cannot create prescriptions"
            }), 403

        data = _request_data()

        required_fields = [
            "patient_id",
            "medical_record_id",
            "doctor_membership_id",
            "items",
        ]

        missing_fields = [
            field
            for field in required_fields
            if not data.get(field)
        ]

        if missing_fields:
            return jsonify({
                "error": "Required prescription fields are missing",
                "missing_fields": missing_fields,
            }), 400

        prescription = PrescriptionService.create_prescription(
            hospital_id=g.current_hospital_id,
            patient_id=data["patient_id"],
            medical_record_id=data["medical_record_id"],
            doctor_membership_id=data["doctor_membership_id"],
            created_by=_current_user_id(),
            items=data["items"],
            valid_until=data.get("valid_until"),
        )

        return jsonify({
            "message": "Prescription created successfully",
            "prescription": prescription,
        }), 201

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Prescription creation failed"
        )

        return jsonify({
            "error": "Unable to create prescription"
        }), 500


@prescription_bp.post("/<prescription_id>/issue")
@authentication_required
@hospital_access_required
@permission_required("prescriptions.create")
def issue_prescription(prescription_id):
    if _is_patient():
        return jsonify({
            "error": "Patient accounts cannot issue prescriptions"
        }), 403

    try:
        prescription = PrescriptionService.issue_prescription(
            prescription_id,
            g.current_hospital_id,
        )

        return jsonify({
            "message": "Prescription issued successfully",
            "prescription": prescription,
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Prescription issuing failed"
        )

        return jsonify({
            "error": "Unable to issue prescription"
        }), 500


@prescription_bp.post("/<prescription_id>/cancel")
@authentication_required
@hospital_access_required
@permission_required("prescriptions.create")
def cancel_prescription(prescription_id):
    if _is_patient():
        return jsonify({
            "error": "Patient accounts cannot cancel prescriptions"
        }), 403

    try:
        data = _request_data()

        prescription = PrescriptionService.cancel_prescription(
            prescription_id=prescription_id,
            hospital_id=g.current_hospital_id,
            cancellation_reason=data.get("reason"),
        )

        return jsonify({
            "message": "Prescription cancelled successfully",
            "prescription": prescription,
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Prescription cancellation failed"
        )

        return jsonify({
            "error": "Unable to cancel prescription"
        }), 500
