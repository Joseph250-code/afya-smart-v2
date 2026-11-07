
from flask import Blueprint, request, jsonify, g, current_app

from ..services.appointment_service import AppointmentService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


appointment_bp = Blueprint(
    "appointments",
    __name__,
    url_prefix="/api/appointments"
)


@appointment_bp.get("/")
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
            offset=offset
        )

        return jsonify({
            "appointments": appointments,
            "count": len(appointments)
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
            g.current_hospital_id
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


@appointment_bp.post("/")
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def create_appointment():
    data = request.get_json(silent=True) or {}

    required_fields = [
        "patient_id",
        "doctor_membership_id",
        "appointment_date",
        "start_time",
        "end_time"
    ]

    missing_fields = [
        field
        for field in required_fields
        if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Required appointment fields are missing",
            "missing_fields": missing_fields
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
                "consultation"
            ),
            reason=data.get("reason"),
            payment_method=data.get("payment_method"),
            created_by=g.current_user.id,
            notes=data.get("notes")
        )

        return jsonify({
            "message": "Appointment created successfully",
            "appointment": appointment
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

    new_status = data.get("status")

    if not new_status:
        return jsonify({
            "error": "Appointment status is required"
        }), 400

    try:
        appointment = AppointmentService.update_appointment_status(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            new_status=new_status,
            cancellation_reason=data.get("cancellation_reason")
        )

        if not appointment:
            return jsonify({
                "error": "Appointment not found"
            }), 404

        return jsonify({
            "message": "Appointment status updated successfully",
            "appointment": appointment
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

    if "notes" not in data:
        return jsonify({
            "error": "Notes field is required"
        }), 400

    try:
        appointment = AppointmentService.update_appointment_notes(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            notes=data.get("notes")
        )

        if not appointment:
            return jsonify({
                "error": "Appointment not found"
            }), 404

        return jsonify({
            "message": "Appointment notes updated successfully",
            "appointment": appointment
        }), 200

    except Exception:
        current_app.logger.exception(
            "Appointment notes update failed"
        )

        return jsonify({
            "error": "Unable to update appointment notes"
        }), 500

