
from flask import Blueprint, request, jsonify, g, current_app

from ..services.patient_registration_service import (
    PatientRegistrationService
)
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


patient_registration_bp = Blueprint(
    "patient_registration",
    __name__
)


# =========================================================
# PATIENT ENDPOINTS
# =========================================================

@patient_registration_bp.get("/hospitals")
@authentication_required
def list_active_hospitals():
    """
    List hospitals currently accepting patient registrations.
    Any authenticated Afya Smart account can access this.
    """
    try:
        hospitals = (
            PatientRegistrationService.list_active_hospitals()
        )

        return jsonify({
            "hospitals": hospitals,
            "count": len(hospitals)
        }), 200

    except Exception:
        current_app.logger.exception(
            "Active hospital listing failed"
        )

        return jsonify({
            "error": "Unable to retrieve hospitals"
        }), 500


@patient_registration_bp.post("/requests")
@authentication_required
def submit_registration_request():
    """
    Submit a request to register at a hospital.

    The patient must already have a general Afya Smart account.
    Exactly three emergency contacts are required.
    """
    data = request.get_json(silent=True) or {}

    hospital_id = data.get("hospital_id")
    emergency_contacts = data.get("emergency_contacts")
    notes = data.get("notes")

    if not hospital_id:
        return jsonify({
            "error": "Hospital ID is required"
        }), 400

    try:
        registration = (
            PatientRegistrationService.submit_request(
                profile_id=g.current_user.id,
                hospital_id=hospital_id,
                emergency_contacts=emergency_contacts,
                notes=notes
            )
        )

        return jsonify({
            "message": (
                "Hospital registration request submitted "
                "successfully"
            ),
            "registration_request": registration
        }), 201

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Patient registration request submission failed"
        )

        return jsonify({
            "error": "Unable to submit registration request"
        }), 500


@patient_registration_bp.get("/requests")
@authentication_required
def list_my_registration_requests():
    """
    Return registration requests belonging to the
    currently authenticated patient.
    """
    try:
        requests_list = (
            PatientRegistrationService.list_my_requests(
                profile_id=g.current_user.id
            )
        )

        return jsonify({
            "requests": requests_list,
            "count": len(requests_list)
        }), 200

    except Exception:
        current_app.logger.exception(
            "Patient registration request listing failed"
        )

        return jsonify({
            "error": "Unable to retrieve registration requests"
        }), 500


# =========================================================
# HOSPITAL STAFF ENDPOINTS
# =========================================================

@patient_registration_bp.get("/pending")
@authentication_required
@hospital_access_required
@permission_required("patients.manage")
def list_pending_registration_requests():
    """
    List pending patient registration requests for the
    currently selected hospital.

    Only authorized hospital personnel can access this.
    """
    try:
        pending_requests = (
            PatientRegistrationService.list_pending_requests(
                hospital_id=g.current_hospital_id
            )
        )

        return jsonify({
            "requests": pending_requests,
            "count": len(pending_requests)
        }), 200

    except Exception:
        current_app.logger.exception(
            "Pending patient registration listing failed"
        )

        return jsonify({
            "error": "Unable to retrieve pending requests"
        }), 500


@patient_registration_bp.patch("/requests/<request_id>/review")
@authentication_required
@hospital_access_required
@permission_required("patients.manage")
def review_registration_request(request_id):
    """
    Approve or reject a patient registration request.

    Approval creates a hospital-specific patient record
    through the existing PatientService.
    """
    data = request.get_json(silent=True) or {}

    decision = data.get("decision")
    rejection_reason = data.get("rejection_reason")
    patient_number = data.get("patient_number")

    if decision not in {"approved", "rejected"}:
        return jsonify({
            "error": (
                "Decision must be either approved or rejected"
            )
        }), 400

    try:
        result = (
            PatientRegistrationService.review_request(
                request_id=request_id,
                hospital_id=g.current_hospital_id,
                reviewer_id=g.current_user.id,
                decision=decision,
                rejection_reason=rejection_reason,
                patient_number=patient_number
            )
        )

        if decision == "approved":
            return jsonify({
                "message": (
                    "Patient registration approved successfully"
                ),
                "registration_request": result["request"],
                "patient": result["patient"]
            }), 200

        return jsonify({
            "message": (
                "Patient registration request rejected"
            ),
            "registration_request": result["request"]
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Patient registration review failed"
        )

        return jsonify({
            "error": "Unable to review registration request"
        }), 500
