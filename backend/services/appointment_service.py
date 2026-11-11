
from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import uuid4
import logging

from ..extensions import get_supabase_admin
from .billing_service import BillingService
from .notification_service import NotificationService


logger = logging.getLogger(__name__)


class AppointmentService:
    VALID_TYPES = {
        "consultation",
        "follow_up",
        "emergency",
        "telemedicine",
    }

    # These are the exact statuses allowed by appointments_status_check.
    VALID_STATUSES = {
        "pending",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
    }

    VALID_PAYMENT_METHODS = {"mpesa", "cash", "card"}

    @staticmethod
    def _client():
        client = get_supabase_admin()
        if client is None:
            raise RuntimeError("Database service is unavailable.")
        return client

    @staticmethod
    def _single(response):
        if not response or not response.data:
            return None
        if isinstance(response.data, list):
            return response.data[0] if response.data else None
        return response.data

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _parse_time(value):
        """Accept HH:MM or HH:MM:SS and return a time object."""
        if not isinstance(value, str):
            raise ValueError("Appointment times must be provided as text.")

        for fmt in ("%H:%M", "%H:%M:%S"):
            try:
                return datetime.strptime(value.strip(), fmt).time()
            except ValueError:
                continue

        raise ValueError("Times must use HH:MM format.")

    @staticmethod
    def _format_time(value):
        return value.strftime("%H:%M:%S")

    @staticmethod
    def _validate_time_range(start_time, end_time):
        start = AppointmentService._parse_time(str(start_time))
        end = AppointmentService._parse_time(str(end_time))

        if end <= start:
            raise ValueError(
                "Appointment end time must be later than its start time."
            )

        return start, end

    @staticmethod
    def get_appointment(appointment_id, hospital_id):
        response = (
            AppointmentService._client()
            .table("appointments")
            .select("*")
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )
        return AppointmentService._single(response)

    @staticmethod
    def list_appointments(
        hospital_id,
        appointment_date=None,
        status=None,
        patient_id=None,
        doctor_membership_id=None,
        limit=50,
        offset=0,
        doctor_membership_ids=None,
    ):
        limit = max(1, min(int(limit), 100))
        offset = max(0, int(offset))

        query = (
            AppointmentService._client()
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
                raise ValueError("Invalid appointment status.")
            query = query.eq("status", status)

        if patient_id:
            query = query.eq("patient_id", patient_id)

        # When multiple verified doctor memberships are supplied,
        # restrict results to appointments assigned to those memberships.
        # This takes precedence over the single-membership filter.
        if doctor_membership_ids is not None:
            membership_ids = [
                str(membership_id).strip()
                for membership_id in doctor_membership_ids
                if membership_id is not None
                and str(membership_id).strip()
            ]

            if not membership_ids:
                return []

            query = query.in_(
                "doctor_membership_id",
                membership_ids
            )

        elif doctor_membership_id:
            query = query.eq(
                "doctor_membership_id", doctor_membership_id
            )

        return query.execute().data or []

    @staticmethod
    def validate_patient(patient_id, hospital_id):
        response = (
            AppointmentService._client()
            .table("patients")
            .select("id, patient_status")
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        patient = AppointmentService._single(response)

        if not patient:
            raise ValueError("Patient does not belong to this hospital.")

        if patient.get("patient_status") != "active":
            raise ValueError(
                "Appointments cannot be created for an inactive patient."
            )

        return patient

    @staticmethod
    def validate_doctor(doctor_membership_id, hospital_id):
        """
        Verify that the selected doctor has an active membership
        at the requested hospital and that their assigned role is doctor.

        The roles table uses the 'code' column, not 'scope'.
        """
        client = AppointmentService._client()

        membership_response = (
            client.table("hospital_memberships")
            .select(
                "id, hospital_id, user_id, role_id, membership_status"
            )
            .eq("id", doctor_membership_id)
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        membership = AppointmentService._single(membership_response)

        if not membership:
            raise ValueError(
                "Doctor does not have an active membership at this hospital."
            )

        role_response = (
            client.table("roles")
            .select("code")
            .eq("id", membership["role_id"])
            .limit(1)
            .execute()
        )

        role = AppointmentService._single(role_response)

        if not role:
            raise ValueError("Doctor role could not be verified.")

        if role.get("code") != "doctor":
            raise ValueError(
                "The selected staff member is not a hospital doctor."
            )

        return membership

    @staticmethod
    def get_service_fee(hospital_id, appointment_type):
        response = (
            AppointmentService._client()
            .table("hospital_service_fees")
            .select(
                "id, hospital_id, service_type, amount, currency, is_active"
            )
            .eq("hospital_id", hospital_id)
            .eq("service_type", appointment_type)
            .eq("is_active", True)
            .limit(1)
            .execute()
        )

        fee = AppointmentService._single(response)

        if not fee:
            raise ValueError(
                "This hospital has not configured an active fee for "
                f"{appointment_type.replace('_', ' ')} appointments."
            )

        amount = Decimal(str(fee["amount"]))

        if not amount.is_finite() or amount <= 0:
            raise ValueError("The configured appointment fee is invalid.")

        if fee.get("currency", "KES") != "KES":
            raise ValueError(
                "Appointment billing currently supports KES only."
            )

        return fee

    @staticmethod
    def _notify_profile(
        recipient_id,
        hospital_id,
        title,
        message,
        notification_type="appointment",
        data=None,
    ):
        if not recipient_id:
            return False

        try:
            NotificationService.create_notification(
                recipient_id=recipient_id,
                hospital_id=hospital_id,
                notification_type=notification_type,
                title=title,
                message=message,
                data=data or {},
            )
            return True
        except Exception:
            logger.exception(
                "Appointment notification could not be created."
            )
            return False

    @staticmethod
    def _notify_patient(appointment, hospital_id, title, message, event):
        patient_response = (
            AppointmentService._client()
            .table("patients")
            .select("profile_id")
            .eq("id", appointment["patient_id"])
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        patient = AppointmentService._single(patient_response)
        if not patient:
            return False

        return AppointmentService._notify_profile(
            recipient_id=patient.get("profile_id"),
            hospital_id=hospital_id,
            title=title,
            message=message,
            data={
                "event": event,
                "appointment_id": appointment["id"],
                "appointment_number": appointment.get(
                    "appointment_number"
                ),
            },
        )

    @staticmethod
    def _notify_doctor(appointment, hospital_id, title, message, event):
        membership_response = (
            AppointmentService._client()
            .table("hospital_memberships")
            .select("user_id")
            .eq("id", appointment["doctor_membership_id"])
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        membership = AppointmentService._single(membership_response)
        if not membership:
            return False

        return AppointmentService._notify_profile(
            recipient_id=membership.get("user_id"),
            hospital_id=hospital_id,
            title=title,
            message=message,
            data={
                "event": event,
                "appointment_id": appointment["id"],
                "appointment_number": appointment.get(
                    "appointment_number"
                ),
            },
        )

    @staticmethod
    def _check_doctor_time_conflict(
        hospital_id,
        doctor_membership_id,
        appointment_date,
        start_time,
        end_time,
        exclude_appointment_id=None,
    ):
        """
        Check for overlapping active bookings.

        The database exclusion constraint remains the final protection
        against simultaneous requests.
        """
        query = (
            AppointmentService._client()
            .table("appointments")
            .select("id, start_time, end_time, status")
            .eq("hospital_id", hospital_id)
            .eq("doctor_membership_id", doctor_membership_id)
            .eq("appointment_date", appointment_date)
            .in_(
                "status",
                ["pending", "confirmed"],
            )
        )

        response = query.execute()

        requested_start, requested_end = (
            AppointmentService._validate_time_range(
                start_time, end_time
            )
        )

        for existing in response.data or []:
            if (
                exclude_appointment_id
                and str(existing.get("id"))
                == str(exclude_appointment_id)
            ):
                continue

            existing_start = AppointmentService._parse_time(
                existing["start_time"]
            )
            existing_end = AppointmentService._parse_time(
                existing["end_time"]
            )

            if (
                requested_start < existing_end
                and requested_end > existing_start
            ):
                raise ValueError(
                    "The doctor already has an appointment request or "
                    "booking during this time. Please choose another time."
                )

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
        notes=None,
    ):
        if appointment_type not in AppointmentService.VALID_TYPES:
            raise ValueError("Invalid appointment type.")

        if appointment_type == "emergency":
            raise ValueError(
                "Emergency cases must be assessed immediately at the "
                "nearest emergency department or by local emergency "
                "services. Do not submit an emergency as a routine "
                "appointment request."
            )

        # Payment is selected only after the doctor approves the request.
        if payment_method not in {None, "mpesa", "cash", "card"}:
            raise ValueError(
                "Payment method must be selected after appointment approval."
            )

        try:
            appointment_day = date.fromisoformat(str(appointment_date))
        except (TypeError, ValueError):
            raise ValueError("Appointment date must use YYYY-MM-DD.")

        start, end = AppointmentService._validate_time_range(
            start_time, end_time
        )

        if appointment_day < date.today():
            raise ValueError("Appointments cannot be scheduled in the past.")

        if (
            appointment_day == date.today()
            and start <= datetime.now().time()
        ):
            raise ValueError(
                "The requested appointment start time must be in the future."
            )

        AppointmentService.validate_patient(patient_id, hospital_id)
        AppointmentService.validate_doctor(
            doctor_membership_id, hospital_id
        )

        # Ensure the hospital has configured a fee before accepting requests.
        AppointmentService.get_service_fee(hospital_id, appointment_type)

        AppointmentService._check_doctor_time_conflict(
            hospital_id=hospital_id,
            doctor_membership_id=doctor_membership_id,
            appointment_date=appointment_day.isoformat(),
            start_time=AppointmentService._format_time(start),
            end_time=AppointmentService._format_time(end),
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
            "start_time": AppointmentService._format_time(start),
            "end_time": AppointmentService._format_time(end),
            "status": "pending",
            "payment_status": "pending",
            "payment_method": None,
            "created_by": created_by,
            "reason": reason,
            "notes": notes,
        }

        try:
            response = (
                AppointmentService._client()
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
                    "The doctor already has an appointment during this time."
                )
            raise

        appointment = AppointmentService._single(response)
        if not appointment:
            raise RuntimeError(
                "Appointment request could not be created."
            )

        appointment["invoice"] = None
        appointment["amount_due"] = None
        appointment["currency"] = "KES"

        AppointmentService._notify_doctor(
            appointment,
            hospital_id,
            "New appointment request",
            (
                f"A patient has requested an appointment for "
                f"{appointment['appointment_date']} from "
                f"{appointment['start_time']} to "
                f"{appointment['end_time']}."
            ),
            "appointment_request_created",
        )

        return appointment

    @staticmethod
    def _create_or_get_appointment_invoice(
        appointment, hospital_id, created_by
    ):
        client = AppointmentService._client()

        existing_items = (
            client.table("invoice_items")
            .select("invoice_id")
            .eq("hospital_id", hospital_id)
            .eq("service_reference_id", appointment["id"])
            .eq("service_type", "appointment")
            .limit(1)
            .execute()
        ).data or []

        if existing_items:
            invoice_response = (
                client.table("invoices")
                .select("*")
                .eq("id", existing_items[0]["invoice_id"])
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )
            invoice = AppointmentService._single(invoice_response)
            if invoice:
                return invoice

        fee = AppointmentService.get_service_fee(
            hospital_id,
            appointment.get("appointment_type", "consultation"),
        )

        return BillingService.create_invoice(
            hospital_id=hospital_id,
            user_id=created_by,
            data={
                "patient_id": appointment["patient_id"],
                "description": (
                    "Approved appointment "
                    f"{appointment.get('appointment_number', '')}"
                ),
                "items": [{
                    "description": "Consultation",
                    "service_type": "appointment",
                    "service_reference_id": appointment["id"],
                    "quantity": 1,
                    "unit_price": fee["amount"],
                }],
            },
        )

    @staticmethod
    def approve_appointment(
        appointment_id, hospital_id, approved_by
    ):
        appointment = AppointmentService.get_appointment(
            appointment_id, hospital_id
        )

        if not appointment:
            raise ValueError("Appointment not found.")

        if appointment.get("status") != "pending":
            raise ValueError(
                "Only pending appointment requests can be approved."
            )

        AppointmentService._check_doctor_time_conflict(
            hospital_id=hospital_id,
            doctor_membership_id=appointment["doctor_membership_id"],
            appointment_date=appointment["appointment_date"],
            start_time=appointment["start_time"],
            end_time=appointment["end_time"],
            exclude_appointment_id=appointment_id,
        )

        # Create or retrieve the configured-fee invoice.
        # Invoice creation does not settle or mark the invoice as paid.
        invoice = AppointmentService._create_or_get_appointment_invoice(
            appointment, hospital_id, approved_by
        )

        # The database permits "confirmed", not "approved_awaiting_payment".
        # Payment status remains pending until payment is actually verified.
        update_data = {
            "status": "confirmed",
            "payment_status": "pending",
            "payment_method": None,
        }

        response = (
            AppointmentService._client()
            .table("appointments")
            .update(update_data)
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .execute()
        )

        updated = AppointmentService._single(response)
        if not updated:
            raise RuntimeError(
                "Appointment approval could not be saved. "
                "Refresh and check its current status."
            )

        updated["invoice"] = invoice
        updated["amount_due"] = invoice.get("balance_due")
        updated["currency"] = invoice.get("currency", "KES")

        AppointmentService._notify_patient(
            updated,
            hospital_id,
            "Your appointment has been approved",
            (
                "Your doctor approved the appointment. "
                "Choose a payment method to complete payment."
            ),
            "appointment_approved",
        )

        return updated

    @staticmethod
    def propose_new_time(
        appointment_id,
        hospital_id,
        start_time,
        end_time,
        proposed_by,
    ):
        appointment = AppointmentService.get_appointment(
            appointment_id, hospital_id
        )

        if not appointment:
            raise ValueError("Appointment not found.")

        if appointment.get("status") != "pending":
            raise ValueError(
                "An alternative time can only be proposed for a pending request."
            )

        start, end = AppointmentService._validate_time_range(
            start_time, end_time
        )

        AppointmentService._check_doctor_time_conflict(
            hospital_id=hospital_id,
            doctor_membership_id=appointment["doctor_membership_id"],
            appointment_date=appointment["appointment_date"],
            start_time=AppointmentService._format_time(start),
            end_time=AppointmentService._format_time(end),
            exclude_appointment_id=appointment_id,
        )

        # Keep status as pending because reschedule_proposed is not an
        # allowed value in appointments_status_check.
        update_data = {
            "proposed_start_time": AppointmentService._format_time(start),
            "proposed_end_time": AppointmentService._format_time(end),
        }

        response = (
            AppointmentService._client()
            .table("appointments")
            .update(update_data)
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .execute()
        )

        updated = AppointmentService._single(response)
        if not updated:
            raise RuntimeError(
                "The alternative time could not be saved."
            )

        AppointmentService._notify_patient(
            updated,
            hospital_id,
            "Your doctor proposed another appointment time",
            (
                f"Your doctor proposed {updated['proposed_start_time']} "
                f"to {updated['proposed_end_time']}. Review and accept "
                "the proposed time in your appointments page."
            ),
            "appointment_reschedule_proposed",
        )

        return updated

    @staticmethod
    def accept_proposed_time(
        appointment_id, hospital_id, patient_id, accepted_by
    ):
        appointment = AppointmentService.get_appointment(
            appointment_id, hospital_id
        )

        if (
            not appointment
            or str(appointment.get("patient_id")) != str(patient_id)
        ):
            raise ValueError("Appointment not found.")

        if appointment.get("status") != "pending":
            raise ValueError(
                "There is no pending appointment awaiting time acceptance."
            )

        proposed_start = appointment.get("proposed_start_time")
        proposed_end = appointment.get("proposed_end_time")

        if not proposed_start or not proposed_end:
            raise ValueError(
                "There is no complete proposed appointment time."
            )

        AppointmentService._validate_time_range(
            proposed_start, proposed_end
        )

        AppointmentService._check_doctor_time_conflict(
            hospital_id=hospital_id,
            doctor_membership_id=appointment["doctor_membership_id"],
            appointment_date=appointment["appointment_date"],
            start_time=proposed_start,
            end_time=proposed_end,
            exclude_appointment_id=appointment_id,
        )

        # Patient acceptance of the doctor's proposed time confirms the
        # appointment. Payment remains a separate, outstanding step.
        invoice = AppointmentService._create_or_get_appointment_invoice(
            appointment, hospital_id, accepted_by
        )

        update_data = {
            "start_time": proposed_start,
            "end_time": proposed_end,
            "status": "confirmed",
            "payment_status": "pending",
            "payment_method": None,
        }

        response = (
            AppointmentService._client()
            .table("appointments")
            .update(update_data)
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .eq("patient_id", patient_id)
            .eq("status", "pending")
            .execute()
        )

        updated = AppointmentService._single(response)
        if not updated:
            raise RuntimeError(
                "The proposed appointment time could not be accepted."
            )

        updated["invoice"] = invoice
        updated["amount_due"] = invoice.get("balance_due")
        updated["currency"] = invoice.get("currency", "KES")

        AppointmentService._notify_doctor(
            updated,
            hospital_id,
            "Patient accepted the proposed appointment time",
            (
                "The patient accepted your proposed appointment time. "
                "The appointment is confirmed and payment is outstanding."
            ),
            "appointment_reschedule_accepted",
        )

        return updated

    @staticmethod
    def select_payment_method(
        appointment_id,
        hospital_id,
        patient_id,
        payment_method,
        selected_by,
    ):
        if payment_method not in AppointmentService.VALID_PAYMENT_METHODS:
            raise ValueError("Choose M-Pesa, cash or card.")

        appointment = AppointmentService.get_appointment(
            appointment_id, hospital_id
        )

        if (
            not appointment
            or str(appointment.get("patient_id")) != str(patient_id)
        ):
            raise ValueError("Appointment not found.")

        # Doctor approval already changes status to confirmed.
        if appointment.get("status") != "confirmed":
            raise ValueError(
                "Payment method can only be selected after doctor approval."
            )

        if appointment.get("payment_status") == "paid":
            raise ValueError("This appointment has already been paid.")

        if appointment.get("payment_method"):
            raise ValueError(
                "A payment method has already been selected for this appointment."
            )

        # Do not change appointment status when a payment method is selected.
        # Cash is still outstanding until staff confirms physical receipt.
        # M-Pesa/card remain unpaid until verified payment confirmation.
        update_data = {
            "payment_method": payment_method,
        }

        response = (
            AppointmentService._client()
            .table("appointments")
            .update(update_data)
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .eq("patient_id", patient_id)
            .eq("status", "confirmed")
            .is_("payment_method", "null")
            .execute()
        )

        updated = AppointmentService._single(response)
        if not updated:
            raise RuntimeError(
                "Payment method could not be saved. "
                "Refresh and try again."
            )

        if payment_method == "cash":
            AppointmentService._notify_doctor(
                updated,
                hospital_id,
                "Appointment confirmed: cash payment",
                (
                    "The patient selected cash. The appointment is confirmed, "
                    "but payment is still outstanding until staff records "
                    "the cash receipt."
                ),
                "appointment_confirmed_cash",
            )
            AppointmentService._notify_patient(
                updated,
                hospital_id,
                "Appointment confirmed",
                (
                    "Your appointment is confirmed. Please pay at the "
                    "hospital when you arrive."
                ),
                "appointment_confirmed_cash",
            )
        else:
            AppointmentService._notify_patient(
                updated,
                hospital_id,
                "Complete your appointment payment",
                (
                    f"You selected {payment_method.upper()}. "
                    "Complete payment to confirm settlement of your invoice."
                ),
                "appointment_payment_method_selected",
            )

        return updated

    @staticmethod
    def update_appointment_status(
        appointment_id,
        hospital_id,
        new_status,
        cancellation_reason=None,
        updated_by=None,
    ):
        if new_status not in {"completed", "cancelled", "no_show"}:
            raise ValueError("Invalid appointment status transition.")

        appointment = AppointmentService.get_appointment(
            appointment_id, hospital_id
        )

        if not appointment:
            raise ValueError("Appointment not found.")

        current_status = appointment.get("status")

        allowed_transitions = {
            "pending": {"cancelled"},
            "confirmed": {"completed", "cancelled", "no_show"},
            "completed": set(),
            "cancelled": set(),
            "no_show": set(),
        }

        if new_status not in allowed_transitions.get(current_status, set()):
            raise ValueError(
                f"Cannot change appointment from {current_status} "
                f"to {new_status}."
            )

        update_data = {"status": new_status}

        if new_status == "completed":
            if not updated_by:
                raise ValueError(
                    "The authenticated staff profile is required "
                    "to complete an appointment."
                )
            update_data["completed_by"] = updated_by

        if new_status == "cancelled":
            update_data["cancellation_reason"] = cancellation_reason

        response = (
            AppointmentService._client()
            .table("appointments")
            .update(update_data)
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .eq("status", current_status)
            .execute()
        )

        updated = AppointmentService._single(response)
        if not updated:
            raise RuntimeError(
                "Appointment status could not be updated."
            )

        if new_status == "cancelled":
            AppointmentService._notify_patient(
                updated,
                hospital_id,
                "Appointment cancelled",
                cancellation_reason or "Your appointment has been cancelled.",
                "appointment_cancelled",
            )

        return updated

    @staticmethod
    def update_appointment_notes(
        appointment_id, hospital_id, notes
    ):
        response = (
            AppointmentService._client()
            .table("appointments")
            .update({"notes": notes})
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )
        return AppointmentService._single(response)
