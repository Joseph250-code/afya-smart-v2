

from flask import Blueprint, request, jsonify, g, current_app

from ..services.prescription_service import PrescriptionService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


prescription_bp = Blueprint(
    "prescriptions",
    __name__,
    url_prefix="/api/prescriptions"
)


@prescription_bp.get("/")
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

        prescriptions = PrescriptionService.list_prescriptions(
            hospital_id=g.current_hospital_id,
            patient_id=request.args.get("patient_id"),
            prescription_status=request.args.get("status"),
            limit=limit,
            offset=offset
        )

        return jsonify({
            "prescriptions": prescriptions,
            "count": len(prescriptions)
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
            g.current_hospital_id
        )

        if not prescription:
            return jsonify({
                "error": "Prescription not found"
            }), 404

        return jsonify({
            "prescription": prescription
        }), 200

    except Exception:
        current_app.logger.exception(
            "Prescription retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve prescription"
        }), 500


@prescription_bp.post("/")
@authentication_required
@hospital_access_required
@permission_required("prescriptions.create")
def create_prescription():
    data = request.get_json(silent=True) or {}

    required_fields = [
        "patient_id",
        "medical_record_id",
        "doctor_membership_id",
        "items"
    ]

    missing_fields = [
        field
        for field in required_fields
        if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Required prescription fields are missing",
            "missing_fields": missing_fields
        }), 400

    try:
        prescription = PrescriptionService.create_prescription(
            hospital_id=g.current_hospital_id,
            patient_id=data["patient_id"],
            medical_record_id=data["medical_record_id"],
            doctor_membership_id=data["doctor_membership_id"],
            created_by=g.current_user.id,
            items=data["items"],
            clinical_instructions=data.get(
                "clinical_instructions"
            ),
            valid_until=data.get("valid_until")
        )

        return jsonify({
            "message": "Prescription created successfully",
            "prescription": prescription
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
    try:
        prescription = PrescriptionService.issue_prescription(
            prescription_id,
            g.current_hospital_id
        )

        return jsonify({
            "message": "Prescription issued successfully",
            "prescription": prescription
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
    data = request.get_json(silent=True) or {}

    try:
        prescription = PrescriptionService.cancel_prescription(
            prescription_id=prescription_id,
            hospital_id=g.current_hospital_id,
            cancellation_reason=data.get("reason")
        )

        return jsonify({
            "message": "Prescription cancelled successfully",
            "prescription": prescription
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
