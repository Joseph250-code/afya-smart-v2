
from flask import Blueprint, request, jsonify, g, current_app

from ..services.appointment_service import AppointmentService
from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


appointment_bp = Blueprint("appointments", __name__)


def _get_patient_record(profile_id, hospital_id):
    """Resolve the authenticated user's active patient record."""
    client = get_supabase_admin()
    if client is None:
        raise RuntimeError("Database service is unavailable.")

    response = (
        client.table("patients")
        .select("id, hospital_id, profile_id, patient_status")
        .eq("profile_id", profile_id)
        .eq("hospital_id", hospital_id)
        .eq("patient_status", "active")
        .limit(1)
        .execute()
    )

    return response.data[0] if response.data else None


def _get_owned_appointment(appointment_id, hospital_id, profile_id):
    """Ensure a patient can only access their own appointment."""
    patient = _get_patient_record(profile_id, hospital_id)
    if not patient:
        return None

    appointment = AppointmentService.get_appointment(
        appointment_id, hospital_id
    )

    if not appointment:
        return None

    if str(appointment.get("patient_id")) != str(patient["id"]):
        return None

    return appointment


def _get_appointment_visibility_context():
    """
    Resolve the authenticated staff member's appointment visibility.

    Doctors are restricted to appointments assigned to their active
    doctor membership or memberships at the selected hospital.

    Hospital administrators and receptionists retain hospital-wide
    appointment visibility.
    """
    memberships = getattr(g, "current_memberships", []) or []

    if not isinstance(memberships, list):
        raise ValueError("Invalid hospital membership context.")

    user_id = str(getattr(g, "current_user_id", "") or "")
    hospital_id = str(getattr(g, "current_hospital_id", "") or "")

    active_memberships = [
        membership
        for membership in memberships
        if (
            isinstance(membership, dict)
            and str(membership.get("user_id") or "") == user_id
            and str(membership.get("hospital_id") or "") == hospital_id
            and membership.get("membership_status") == "active"
            and membership.get("id")
            and membership.get("role_id")
        )
    ]

    if not active_memberships:
        return [], False, False

    role_ids = list({
        str(membership["role_id"])
        for membership in active_memberships
    })

    client = get_supabase_admin()

    if client is None:
        raise RuntimeError("Database service is unavailable.")

    role_response = (
        client.table("roles")
        .select("id,code")
        .in_("id", role_ids)
        .execute()
    )

    role_codes_by_id = {
        str(role.get("id")): str(role.get("code") or "").strip().lower()
        for role in (role_response.data or [])
        if isinstance(role, dict) and role.get("id")
    }

    doctor_membership_ids = []
    is_doctor = False
    has_hospital_wide_role = False

    for membership in active_memberships:
        role_code = role_codes_by_id.get(
            str(membership.get("role_id")),
            ""
        )

        if role_code == "doctor":
            is_doctor = True
            doctor_membership_ids.append(
                str(membership["id"])
            )

        if role_code in {
            "hospital_admin",
            "receptionist",
        }:
            has_hospital_wide_role = True

    return (
        doctor_membership_ids,
        is_doctor,
        has_hospital_wide_role
    )


def _doctor_or_admin_can_manage(appointment):
    """Only the assigned doctor or a hospital administrator may decide."""
    memberships = getattr(g, "current_memberships", []) or []
    client = get_supabase_admin()

    if client is None:
        return False

    for membership in memberships:
        if not isinstance(membership, dict):
            continue

        role_id = membership.get("role_id")
        membership_id = membership.get("id")

        if not role_id:
            continue

        role_response = (
            client.table("roles")
            .select("code")
            .eq("id", role_id)
            .limit(1)
            .execute()
        )

        roles = role_response.data or []
        role_code = roles[0].get("code") if roles else None

        if role_code == "hospital_admin":
            return True

        if (
            role_code == "doctor"
            and str(membership_id)
            == str(appointment.get("doctor_membership_id"))
        ):
            return True

    return False


# ---------------------------------------------------------
# PATIENT APPOINTMENT ENDPOINTS
# ---------------------------------------------------------

@appointment_bp.get("/mine")
@authentication_required
def list_my_appointments():
    try:
        hospital_id = request.args.get("hospital_id")

        if not hospital_id:
            return jsonify({"error": "Hospital ID is required"}), 400

        patient = _get_patient_record(g.current_user_id, hospital_id)

        if not patient:
            return jsonify({
                "error": "No active patient registration was found at this hospital"
            }), 403

        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({"error": "Invalid pagination values"}), 400

        appointments = AppointmentService.list_appointments(
            hospital_id=hospital_id,
            patient_id=patient["id"],
            status=request.args.get("status"),
            limit=limit,
            offset=offset
        )

        return jsonify({
            "appointments": appointments,
            "count": len(appointments)
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Patient appointment listing failed")
        return jsonify({
            "error": "Unable to retrieve your appointments"
        }), 500


@appointment_bp.post("/book")
@authentication_required
def book_patient_appointment():
    data = request.get_json(silent=True) or {}

    required_fields = [
        "hospital_id",
        "doctor_membership_id",
        "appointment_date",
        "start_time",
        "end_time"
    ]

    missing_fields = [
        field for field in required_fields if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Required appointment fields are missing",
            "missing_fields": missing_fields
        }), 400

    try:
        patient = _get_patient_record(
            g.current_user_id,
            data["hospital_id"]
        )

        if not patient:
            return jsonify({
                "error": "You do not have an active patient registration at this hospital"
            }), 403

        # Payment is deliberately not selected during the initial request.
        appointment = AppointmentService.create_appointment(
            hospital_id=data["hospital_id"],
            patient_id=patient["id"],
            doctor_membership_id=data["doctor_membership_id"],
            appointment_date=data["appointment_date"],
            start_time=data["start_time"],
            end_time=data["end_time"],
            appointment_type=data.get("appointment_type", "consultation"),
            reason=data.get("reason"),
            payment_method=None,
            created_by=g.current_user_id,
            notes=data.get("notes")
        )

        return jsonify({
            "message": "Appointment request submitted. It is waiting for the doctor's decision.",
            "appointment": appointment
        }), 201

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Patient appointment booking failed")
        return jsonify({
            "error": "Unable to submit appointment request"
        }), 500


@appointment_bp.post("/<appointment_id>/accept-proposal")
@authentication_required
def accept_appointment_proposal(appointment_id):
    data = request.get_json(silent=True) or {}
    hospital_id = data.get("hospital_id") or request.args.get("hospital_id")

    if not hospital_id:
        return jsonify({"error": "Hospital ID is required"}), 400

    try:
        appointment = _get_owned_appointment(
            appointment_id, hospital_id, g.current_user_id
        )

        if not appointment:
            return jsonify({"error": "Appointment not found"}), 404

        updated = AppointmentService.accept_proposed_time(
            appointment_id=appointment_id,
            hospital_id=hospital_id,
            patient_id=appointment["patient_id"],
            accepted_by=g.current_user_id
        )

        return jsonify({
            "message": "Proposed appointment time accepted. The appointment is awaiting payment selection.",
            "appointment": updated
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment proposal acceptance failed")
        return jsonify({
            "error": "Unable to accept the proposed appointment time"
        }), 500


@appointment_bp.patch("/<appointment_id>/payment-method")
@authentication_required
def select_appointment_payment_method(appointment_id):
    data = request.get_json(silent=True) or {}
    hospital_id = data.get("hospital_id") or request.args.get("hospital_id")
    payment_method = data.get("payment_method")

    if not hospital_id:
        return jsonify({"error": "Hospital ID is required"}), 400

    if not payment_method:
        return jsonify({"error": "Payment method is required"}), 400

    try:
        appointment = _get_owned_appointment(
            appointment_id, hospital_id, g.current_user_id
        )

        if not appointment:
            return jsonify({"error": "Appointment not found"}), 404

        updated = AppointmentService.select_payment_method(
            appointment_id=appointment_id,
            hospital_id=hospital_id,
            patient_id=appointment["patient_id"],
            payment_method=payment_method,
            selected_by=g.current_user_id
        )

        message = (
            "Cash selected. Your appointment is confirmed, but payment remains outstanding until the hospital records receipt."
            if payment_method == "cash"
            else "Payment method selected. Your appointment will be confirmed after successful payment verification."
        )

        return jsonify({
            "message": message,
            "appointment": updated
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment payment method selection failed")
        return jsonify({
            "error": "Unable to select the appointment payment method"
        }), 500


# ---------------------------------------------------------
# STAFF APPOINTMENT ENDPOINTS
# ---------------------------------------------------------

@appointment_bp.get("")
@authentication_required
@hospital_access_required
@permission_required("appointments.view")
def list_appointments():
    try:
        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({"error": "Invalid pagination values"}), 400

        (
            doctor_membership_ids,
            is_doctor,
            has_hospital_wide_role
        ) = _get_appointment_visibility_context()

        # A doctor cannot override this filter using a query parameter.
        # Hospital administrators and receptionists retain hospital-wide
        # visibility, even if they also hold a doctor membership.
        if is_doctor and not has_hospital_wide_role:
            if not doctor_membership_ids:
                return jsonify({
                    "error": "Your active doctor membership could not be verified."
                }), 403

            appointments = AppointmentService.list_appointments(
                hospital_id=g.current_hospital_id,
                appointment_date=request.args.get("date"),
                status=request.args.get("status"),
                patient_id=request.args.get("patient_id"),
                doctor_membership_ids=doctor_membership_ids,
                limit=limit,
                offset=offset
            )
        else:
            appointments = AppointmentService.list_appointments(
                hospital_id=g.current_hospital_id,
                appointment_date=request.args.get("date"),
                status=request.args.get("status"),
                patient_id=request.args.get("patient_id"),
                doctor_membership_id=request.args.get("doctor_membership_id"),
                limit=limit,
                offset=offset
            )

        return jsonify({
            "appointments": appointments,
            "count": len(appointments)
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment listing failed")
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
            appointment_id, g.current_hospital_id
        )

        if not appointment:
            return jsonify({"error": "Appointment not found"}), 404

        (
            doctor_membership_ids,
            is_doctor,
            has_hospital_wide_role
        ) = _get_appointment_visibility_context()

        # Prevent doctors from opening another doctor's appointment
        # directly by supplying an appointment ID.
        if (
            is_doctor
            and not has_hospital_wide_role
            and str(appointment.get("doctor_membership_id"))
            not in doctor_membership_ids
        ):
            return jsonify({"error": "Appointment not found"}), 404

        return jsonify({"appointment": appointment}), 200

    except Exception:
        current_app.logger.exception("Appointment retrieval failed")
        return jsonify({
            "error": "Unable to retrieve appointment"
        }), 500


@appointment_bp.post("")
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
        field for field in required_fields if not data.get(field)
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
            appointment_type=data.get("appointment_type", "consultation"),
            reason=data.get("reason"),
            payment_method=None,
            created_by=g.current_user_id,
            notes=data.get("notes")
        )

        return jsonify({
            "message": "Appointment request created successfully",
            "appointment": appointment
        }), 201

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment creation failed")
        return jsonify({
            "error": "Unable to create appointment"
        }), 500


@appointment_bp.patch("/<appointment_id>/approve")
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def approve_appointment(appointment_id):
    try:
        current = AppointmentService.get_appointment(
            appointment_id, g.current_hospital_id
        )

        if not current:
            return jsonify({"error": "Appointment not found"}), 404

        if not _doctor_or_admin_can_manage(current):
            return jsonify({
                "error": "Only the assigned doctor or a hospital administrator can approve this appointment."
            }), 403

        appointment = AppointmentService.approve_appointment(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            approved_by=g.current_user_id
        )

        return jsonify({
            "message": "Appointment approved. The patient can now select a payment method.",
            "appointment": appointment
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment approval failed")
        return jsonify({
            "error": "Unable to approve appointment"
        }), 500


@appointment_bp.patch("/<appointment_id>/propose-time")
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def propose_appointment_time(appointment_id):
    data = request.get_json(silent=True) or {}

    required_fields = ["start_time", "end_time"]
    missing_fields = [
        field for field in required_fields if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Proposed start and end times are required",
            "missing_fields": missing_fields
        }), 400

    try:
        current = AppointmentService.get_appointment(
            appointment_id, g.current_hospital_id
        )

        if not current:
            return jsonify({"error": "Appointment not found"}), 404

        if not _doctor_or_admin_can_manage(current):
            return jsonify({
                "error": "Only the assigned doctor or a hospital administrator can propose another time."
            }), 403

        appointment = AppointmentService.propose_new_time(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            start_time=data["start_time"],
            end_time=data["end_time"],
            proposed_by=g.current_user_id
        )

        return jsonify({
            "message": "Alternative time proposed. The patient must accept it.",
            "appointment": appointment
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment time proposal failed")
        return jsonify({
            "error": "Unable to propose another appointment time"
        }), 500


@appointment_bp.patch("/<appointment_id>/status")
@authentication_required
@hospital_access_required
@permission_required("appointments.manage")
def update_appointment_status(appointment_id):
    data = request.get_json(silent=True) or {}
    new_status = data.get("status")

    if new_status not in {"cancelled", "completed", "no_show"}:
        return jsonify({
            "error": "Use the dedicated approval endpoint to approve bookings. This endpoint only supports cancellation, completion and no-show updates."
        }), 400

    try:
        current = AppointmentService.get_appointment(
            appointment_id, g.current_hospital_id
        )

        if not current:
            return jsonify({"error": "Appointment not found"}), 404

        memberships = getattr(g, "current_memberships", []) or []
        allowed = False
        client = get_supabase_admin()

        for membership in memberships:
            if not isinstance(membership, dict) or not membership.get("role_id"):
                continue

            role_response = (
                client.table("roles")
                .select("code")
                .eq("id", membership.get("role_id"))
                .limit(1)
                .execute()
            )

            roles = role_response.data or []
            role_code = roles[0].get("code") if roles else None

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

        if not allowed:
            return jsonify({
                "error": "Only the assigned doctor or a hospital administrator can update this appointment."
            }), 403

        appointment = AppointmentService.update_appointment_status(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            new_status=new_status,
            cancellation_reason=data.get("cancellation_reason"),
            updated_by=g.current_user_id
        )

        return jsonify({
            "message": "Appointment status updated successfully",
            "appointment": appointment
        }), 200

    except ValueError as error:
        return jsonify({"error": str(error)}), 400

    except Exception:
        current_app.logger.exception("Appointment status update failed")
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
        return jsonify({"error": "Notes field is required"}), 400

    try:
        appointment = AppointmentService.update_appointment_notes(
            appointment_id=appointment_id,
            hospital_id=g.current_hospital_id,
            notes=data.get("notes")
        )

        if not appointment:
            return jsonify({"error": "Appointment not found"}), 404

        return jsonify({
            "message": "Appointment notes updated successfully",
            "appointment": appointment
        }), 200

    except Exception:
        current_app.logger.exception("Appointment notes update failed")
        return jsonify({
            "error": "Unable to update appointment notes"
        }), 500
