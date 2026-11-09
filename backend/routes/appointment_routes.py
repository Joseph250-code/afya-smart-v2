
from flask import Blueprint, request, jsonify, g, current_app

from ..services.appointment_service import AppointmentService
from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


appointment_bp = Blueprint("appointments", __name__)


def _get_patient_record(profile_id, hospital_id):
    """Resolve the authenticated user's active patient record."""
    response = (
        get_supabase_admin()
        .table("patients")
        .select("id, hospital_id, profile_id, patient_status")
        .eq("profile_id", profile_id)
        .eq("hospital_id", hospital_id)
        .eq("patient_status", "active")
        .limit(1)
        .execute()
    )

    return response.data[0] if response.data else None


# ---------------------------------------------------------
# PATIENT APPOINTMENT ENDPOINTS
# ---------------------------------------------------------

@appointment_bp.get("/mine")
@authentication_required
def list_my_appointments():
    try:
        hospital_id = request.args.get("hospital_id")

        if not hospital_id:
            return jsonify({
                "error": "Hospital ID is required"
            }), 400

        patient = _get_patient_record(
            g.current_user_id,
            hospital_id,
        )

        if not patient:
            return jsonify({
                "error": "No active patient registration was found at this hospital"
            }), 403

        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        appointments = AppointmentService.list_appointments(
            hospital_id=hospital_id,
            patient_id=patient["id"],
            status=request.args.get("status"),
            limit=limit,
            offset=offset,
        )

        return jsonify({
            "appointments": appointments,
            "count": len(appointments),
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Patient appointment listing failed"
        )
        return jsonify({
            "error": "Unable to retrieve your appointments"
        }), 500


@appointment_bp.post("/book")
@authentication_required
def book_patient_appointment():
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return jsonify({
            "error": "Request body must be a JSON object"
        }), 400

    required_fields = [
        "hospital_id",
        "doctor_membership_id",
        "appointment_date",
        "start_time",
        "end_time",
    ]

    missing_fields = [
        field for field in required_fields
        if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Required appointment fields are missing",
            "missing_fields": missing_fields,
        }), 400

    try:
        # Never accept patient_id from the browser.
        patient = _get_patient_record(
            g.current_user_id,
            data["hospital_id"],
        )

        if not patient:
            return jsonify({
                "error": "You do not have an active patient registration at this hospital"
            }), 403

        appointment = AppointmentService.create_appointment(
            hospital_id=data["hospital_id"],
            patient_id=patient["id"],
            doctor_membership_id=data["doctor_membership_id"],
            appointment_date=data["appointment_date"],
            start_time=data["start_time"],
            end_time=data["end_time"],
            appointment_type=data.get(
                "appointment_type",
                "consultation",
            ),
            reason=data.get("reason"),
            payment_method=data.get("payment_method"),
            created_by=g.current_user_id,
            notes=data.get("notes"),
        )

        return jsonify({
            "message": "Appointment request submitted successfully",
            "appointment": appointment,
        }), 201

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Patient appointment booking failed"
        )
        return jsonify({
            "error": "Unable to submit appointment request"
        }), 500


# ---------------------------------------------------------
# STAFF APPOINTMENT ENDPOINTS
# ---------------------------------------------------------

@appointment_bp.get("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("appointments.view")
def list_appointments():
    try:
        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        appointments = AppointmentService.list_appointments(
            hospital_id=g.current_hospital_id,
            appointment_date=request.args.get("date"),
            status=request.args.get("status"),
            patient_id=request.args.get("patient_id"),
            doctor_membership_id=request.args.get(
                "doctor_membership_id"
            ),
            limit=limit,
            offset=offset,
        )

        return jsonify({
            "appointments": appointments,
            "count": len(appointments),
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Appointment listing failed"
        )
        return jsonify({
            "error": "Unable to retrieve appointments"
        }), 500


@appointment_bp.get("/<appointment_id>")
@authentication_required
@hospital_access_required
@permission_required("appointments.view")
def get_appointment(appointment_id):
    try:
        appointment = AppointmentService.get_appointment(
            appointment_id,
            g.current_hospital_id,
        )

        if not appointment:
            return jsonify({
                "error": "Appointment not found"
            }), 404

        return jsonify({
            "appointment": appointment
        }), 200

    except Exception:
        current_app.logger.exception(
            "Appointment retrieval failed"
        )
        return jsonify({
            "error": "Unable to retrieve appointment"
        }), 500


@appointment_bp.post("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def create_appointment():
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return jsonify({
            "error": "Request body must be a JSON object"
        }), 400

    required_fields = [
        "patient_id",
        "doctor_membership_id",
        "appointment_date",
        "start_time",
        "end_time",
    ]

    missing_fields = [
        field for field in required_fields
        if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Required appointment fields are missing",
            "missing_fields": missing_fields,
        }), 400

    try:
        appointment = AppointmentService.create_appointment(
            hospital_id=g.current_hospital_id,
            patient_id=data["patient_id"],
            doctor_membership_id=data["doctor_membership_id"],
            appointment_date=data["appointment_date"],
            start_time=data["start_time"],
            end_time=data["end_time"],
            appointment_type=data.get(
                "appointment_type",
                "consultation",
            ),
            reason=data.get("reason"),
            payment_method=data.get("payment_method"),
            created_by=g.current_user_id,
            notes=data.get("notes"),
        )

        return jsonify({
            "message": "Appointment created successfully",
            "appointment": appointment,
        }), 201

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Appointment creation failed"
        )
        return jsonify({
            "error": "Unable to create appointment"
        }), 500


@appointment_bp.patch("/<appointment_id>/status")
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def update_appointment_status(appointment_id):
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return jsonify({
            "error": "Request body must be a JSON object"
        }), 400

    new_status = data.get("status")

    if not new_status:
        return jsonify({
            "error": "Appointment status is required"
        }), 400

    try:
        # Only the assigned doctor or hospital administrator may
        # approve or decline a doctor's appointment request.
        current = AppointmentService.get_appointment(
            appointment_id,
            g.current_hospital_id,
        )

        if not current:
            return jsonify({
                "error": "Appointment not found"
            }), 404

        memberships = getattr(g, "current_memberships", []) or []
        allowed = False

        for membership in memberships:
            if not isinstance(membership, dict):
                continue

            role_id = membership.get("role_id")

            if not role_id:
                continue

            role_response = (
                get_supabase_admin()
                .table("roles")
                .select("code")
                .eq("id", role_id)
                .limit(1)
                .execute()
            )

            role_rows = role_response.data or []
            role_code = (
                role_rows[0].get("code")
                if role_rows else None
            )

            if role_code == "hospital_admin":
                allowed = True
                break

            if (
                role_code == "doctor"
                and str(membership.get("id"))
                == str(current.get("doctor_membership_id"))
            ):
                allowed = True
                break

        if new_status in {"confirmed", "cancelled"} and not allowed:
            return jsonify({
                "error": (
                    "Only the assigned doctor or hospital "
                    "administrator can approve or decline this request"
                )
            }), 403

        appointment = AppointmentService.update_appointment_status(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            new_status=new_status,
            cancellation_reason=data.get("cancellation_reason"),
            updated_by=g.current_user_id,
        )

        if not appointment:
            return jsonify({
                "error": "Appointment not found"
            }), 404

        return jsonify({
            "message": "Appointment status updated successfully",
            "appointment": appointment,
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Appointment status update failed"
        )
        return jsonify({
            "error": "Unable to update appointment status"
        }), 500


@appointment_bp.patch("/<appointment_id>/notes")
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def update_appointment_notes(appointment_id):
    data = request.get_json(silent=True) or {}

    if not isinstance(data, dict):
        return jsonify({
            "error": "Request body must be a JSON object"
        }), 400

    if "notes" not in data:
        return jsonify({
            "error": "Notes field is required"
        }), 400

    try:
        appointment = AppointmentService.update_appointment_notes(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            notes=data.get("notes"),
        )

        if not appointment:
            return jsonify({
                "error": "Appointment not found"
            }), 404

        return jsonify({
            "message": "Appointment notes updated successfully",
            "appointment": appointment,
        }), 200

    except Exception:
        current_app.logger.exception(
            "Appointment notes update failed"
        )
        return jsonify({
            "error": "Unable to update appointment notes"
        }), 500
