
from flask import Blueprint, request, jsonify, g, current_app

from ..services.patient_service import PatientService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


patient_bp = Blueprint(
    "patients",
    __name__,
    url_prefix="/api/patients"
)


@patient_bp.get("/")
@authentication_required
@hospital_access_required
@permission_required("patients.view")
def list_patients():
    try:
        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)
        patient_status = request.args.get("status")

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        patients = PatientService.list_patients(
            hospital_id=g.current_hospital_id,
            patient_status=patient_status,
            limit=limit,
            offset=offset
        )

        return jsonify({
            "patients": patients,
            "count": len(patients)
        }), 200

    except Exception:
        current_app.logger.exception(
            "Patient listing failed"
        )

        return jsonify({
            "error": "Unable to retrieve patients"
        }), 500


@patient_bp.get("/<patient_id>")
@authentication_required
@hospital_access_required
@permission_required("patients.view")
def get_patient(patient_id):
    try:
        patient = PatientService.get_patient(
            patient_id,
            g.current_hospital_id
        )

        if not patient:
            return jsonify({
                "error": "Patient not found"
            }), 404

        return jsonify({
            "patient": patient
        }), 200

    except Exception:
        current_app.logger.exception(
            "Patient retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve patient"
        }), 500


@patient_bp.post("/")
@authentication_required
@hospital_access_required
@permission_required("patients.manage")
def create_patient():
    data = request.get_json(silent=True) or {}

    profile_id = data.get("profile_id")
    patient_number = data.get("patient_number")
    emergency_contacts = data.get("emergency_contacts")
    notes = data.get("notes")

    if not profile_id or not patient_number:
        return jsonify({
            "error": "Profile ID and patient number are required"
        }), 400

    try:
        patient = PatientService.create_patient(
            hospital_id=g.current_hospital_id,
            profile_id=profile_id,
            patient_number=patient_number,
            emergency_contacts=emergency_contacts,
            created_by=g.current_user.id,
            notes=notes
        )

        return jsonify({
            "message": "Patient registered successfully",
            "patient": patient
        }), 201

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Patient registration failed"
        )

        return jsonify({
            "error": "Unable to register patient"
        }), 500


@patient_bp.put("/<patient_id>/emergency-contacts")
@authentication_required
@hospital_access_required
@permission_required("patients.manage")
def update_emergency_contacts(patient_id):
    data = request.get_json(silent=True) or {}

    try:
        contacts = PatientService.update_emergency_contacts(
            patient_id=patient_id,
            hospital_id=g.current_hospital_id,
            emergency_contacts=data.get("emergency_contacts")
        )

        return jsonify({
            "message": "Emergency contacts updated successfully",
            "emergency_contacts": contacts
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Emergency contact update failed"
        )

        return jsonify({
            "error": "Unable to update emergency contacts"
        }), 500


@patient_bp.patch("/<patient_id>/status")
@authentication_required
@hospital_access_required
@permission_required("patients.manage")
def update_patient_status(patient_id):
    data = request.get_json(silent=True) or {}

    patient_status = data.get("patient_status")

    try:
        patient = PatientService.update_patient_status(
            patient_id=patient_id,
            hospital_id=g.current_hospital_id,
            patient_status=patient_status
        )

        if not patient:
            return jsonify({
                "error": "Patient not found"
            }), 404

        return jsonify({
            "message": "Patient status updated successfully",
            "patient": patient
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Patient status update failed"
        )

        return jsonify({
            "error": "Unable to update patient status"
        }), 500


@patient_bp.patch("/<patient_id>/notes")
@authentication_required
@hospital_access_required
@permission_required("patients.manage")
def update_patient_notes(patient_id):
    data = request.get_json(silent=True) or {}

    if "notes" not in data:
        return jsonify({
            "error": "Notes field is required"
        }), 400

    try:
        patient = PatientService.update_patient_notes(
            patient_id=patient_id,
            hospital_id=g.current_hospital_id,
            notes=data.get("notes")
        )

        if not patient:
            return jsonify({
                "error": "Patient not found"
            }), 404

        return jsonify({
            "message": "Patient notes updated successfully",
            "patient": patient
        }), 200

    except Exception:
        current_app.logger.exception(
            "Patient notes update failed"
        )

        return jsonify({
            "error": "Unable to update patient notes"
        }), 500

