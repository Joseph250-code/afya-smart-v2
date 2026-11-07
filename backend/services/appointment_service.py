
from datetime import date, datetime
from uuid import uuid4

from ..extensions import get_supabase_admin


class AppointmentService:

    VALID_TYPES = {
        "consultation",
        "follow_up",
        "emergency",
        "telemedicine"
    }

    VALID_STATUSES = {
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "no_show"
    }

    @staticmethod
    def get_appointment(appointment_id, hospital_id):
        response = (
            get_supabase_admin()
            .table("appointments")
            .select("*")
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def list_appointments(
        hospital_id,
        appointment_date=None,
        status=None,
        patient_id=None,
        doctor_membership_id=None,
        limit=50,
        offset=0
    ):
        query = (
            get_supabase_admin()
            .table("appointments")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("appointment_date")
            .order("start_time")
            .range(offset, offset + limit - 1)
        )

        if appointment_date:
            query = query.eq("appointment_date", appointment_date)

        if status:
            if status not in AppointmentService.VALID_STATUSES:
                raise ValueError("Invalid appointment status")
            query = query.eq("status", status)

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if doctor_membership_id:
            query = query.eq(
                "doctor_membership_id",
                doctor_membership_id
            )

        response = query.execute()

        return response.data or []

    @staticmethod
    def validate_patient(patient_id, hospital_id):
        response = (
            get_supabase_admin()
            .table("patients")
            .select("id, patient_status")
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Patient does not belong to this hospital"
            )

        if response.data[0]["patient_status"] != "active":
            raise ValueError(
                "Appointments cannot be created for an inactive patient"
            )

        return response.data[0]

    @staticmethod
    def validate_doctor(doctor_membership_id, hospital_id):
        client = get_supabase_admin()

        membership_response = (
            client
            .table("hospital_memberships")
            .select(
                "id, hospital_id, user_id, role_id, membership_status"
            )
            .eq("id", doctor_membership_id)
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        if not membership_response.data:
            raise ValueError(
                "Doctor does not have an active membership at this hospital"
            )

        membership = membership_response.data[0]

        role_response = (
            client
            .table("roles")
            .select("code, role_scope")
            .eq("id", membership["role_id"])
            .limit(1)
            .execute()
        )

        if not role_response.data:
            raise ValueError("Doctor role could not be verified")

        role = role_response.data[0]

        if (
            role["code"] != "doctor"
            or role["role_scope"] != "hospital"
        ):
            raise ValueError(
                "The selected staff member is not a hospital doctor"
            )

        return membership

    @staticmethod
    def create_appointment(
        hospital_id,
        patient_id,
        doctor_membership_id,
        appointment_date,
        start_time,
        end_time,
        appointment_type="consultation",
        reason=None,
        payment_method=None,
        created_by=None,
        notes=None
    ):
        if appointment_type not in AppointmentService.VALID_TYPES:
            raise ValueError("Invalid appointment type")

        if payment_method not in {
            None,
            "mpesa",
            "cash",
            "card",
            "bank",
            "insurance"
        }:
            raise ValueError("Invalid payment method")

        try:
            appointment_day = date.fromisoformat(
                str(appointment_date)
            )

            start = datetime.strptime(
                str(start_time),
                "%H:%M"
            ).time()

            end = datetime.strptime(
                str(end_time),
                "%H:%M"
            ).time()

        except (TypeError, ValueError):
            raise ValueError(
                "Date must use YYYY-MM-DD and times must use HH:MM"
            )

        if appointment_day < date.today():
            raise ValueError(
                "Appointments cannot be scheduled in the past"
            )

        if end <= start:
            raise ValueError(
                "Appointment end time must be after start time"
            )

        AppointmentService.validate_patient(
            patient_id,
            hospital_id
        )

        AppointmentService.validate_doctor(
            doctor_membership_id,
            hospital_id
        )

        appointment_number = (
            "AFY-"
            + appointment_day.strftime("%Y%m%d")
            + "-"
            + uuid4().hex[:8].upper()
        )

        data = {
            "hospital_id": hospital_id,
            "patient_id": patient_id,
            "doctor_membership_id": doctor_membership_id,
            "appointment_number": appointment_number,
            "appointment_type": appointment_type,
            "appointment_date": appointment_day.isoformat(),
            "start_time": start.strftime("%H:%M:%S"),
            "end_time": end.strftime("%H:%M:%S"),
            "status": "pending",
            "payment_status": "pending",
            "payment_method": payment_method,
            "created_by": created_by,
            "reason": reason,
            "notes": notes
        }

        try:
            response = (
                get_supabase_admin()
                .table("appointments")
                .insert(data)
                .execute()
            )

        except Exception as error:
            error_message = str(error).lower()

            if (
                "appointments_doctor_no_overlap" in error_message
                or "exclusion constraint" in error_message
                or "23p01" in error_message
            ):
                raise ValueError(
                    "The doctor already has an appointment during this time"
                )

            raise

        return response.data[0] if response.data else None

    @staticmethod
    def update_appointment_status(
        appointment_id,
        hospital_id,
        new_status,
        cancellation_reason=None
    ):
        if new_status not in AppointmentService.VALID_STATUSES:
            raise ValueError("Invalid appointment status")

        appointment = AppointmentService.get_appointment(
            appointment_id,
            hospital_id
        )

        if not appointment:
            raise ValueError("Appointment not found")

        current_status = appointment["status"]

        allowed_transitions = {
            "pending": {"confirmed", "cancelled", "no_show"},
            "confirmed": {"completed", "cancelled", "no_show"},
            "completed": set(),
            "cancelled": set(),
            "no_show": set()
        }

        if new_status not in allowed_transitions[current_status]:
            raise ValueError(
                f"Cannot change appointment from {current_status} to {new_status}"
            )

        if (
            new_status == "completed"
            and appointment["payment_status"] not in {
                "paid",
                "waived"
            }
        ):
            raise ValueError(
                "Payment must be completed or waived before completing the appointment"
            )

        update_data = {
            "status": new_status
        }

        if new_status == "cancelled":
            update_data["cancellation_reason"] = cancellation_reason

        response = (
            get_supabase_admin()
            .table("appointments")
            .update(update_data)
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def update_appointment_notes(
        appointment_id,
        hospital_id,
        notes
    ):
        response = (
            get_supabase_admin()
            .table("appointments")
            .update({
                "notes": notes
            })
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None
