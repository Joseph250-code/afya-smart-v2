
from datetime import date, datetime
from decimal import Decimal
from uuid import uuid4

from ..extensions import get_supabase_admin
from .billing_service import BillingService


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
    def _single(response):
        if not response or not response.data:
            return None

        if isinstance(response.data, list):
            return response.data[0] if response.data else None

        return response.data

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

        return AppointmentService._single(response)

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

        patient = AppointmentService._single(response)

        if not patient:
            raise ValueError(
                "Patient does not belong to this hospital"
            )

        if patient["patient_status"] != "active":
            raise ValueError(
                "Appointments cannot be created for an inactive patient"
            )

        return patient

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

        membership = AppointmentService._single(
            membership_response
        )

        if not membership:
            raise ValueError(
                "Doctor does not have an active membership at this hospital"
            )

        role_response = (
            client
            .table("roles")
            .select("code, role_scope")
            .eq("id", membership["role_id"])
            .limit(1)
            .execute()
        )

        role = AppointmentService._single(role_response)

        if not role:
            raise ValueError("Doctor role could not be verified")

        if (
            role["code"] != "doctor"
            or role["role_scope"] != "hospital"
        ):
            raise ValueError(
                "The selected staff member is not a hospital doctor"
            )

        return membership

    @staticmethod
    def get_service_fee(hospital_id, appointment_type):
        """
        Retrieve the active appointment fee configured by the hospital.
        The fee is never accepted from the browser.
        """

        response = (
            get_supabase_admin()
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
                f"This hospital has not configured an active fee for "
                f"{appointment_type.replace('_', ' ')} appointments"
            )

        amount = Decimal(str(fee["amount"]))

        if not amount.is_finite() or amount <= 0:
            raise ValueError(
                "The configured appointment fee is invalid"
            )

        currency = fee.get("currency", "KES")

        if currency != "KES":
            raise ValueError(
                "Appointment billing currently supports KES only"
            )

        return fee

    @staticmethod
    def _cleanup_failed_booking(
        appointment_id,
        hospital_id
    ):
        """
        Attempt to remove unpaid invoices associated with a booking
        that could not finish its billing process.
        """

        client = get_supabase_admin()

        try:
            items_response = (
                client
                .table("invoice_items")
                .select("invoice_id")
                .eq("hospital_id", hospital_id)
                .eq("service_type", "appointment")
                .eq("service_reference_id", appointment_id)
                .execute()
            )

            invoice_ids = list({
                item["invoice_id"]
                for item in (items_response.data or [])
            })

            for invoice_id in invoice_ids:
                invoice_response = (
                    client
                    .table("invoices")
                    .select("id, invoice_status, amount_paid")
                    .eq("id", invoice_id)
                    .eq("hospital_id", hospital_id)
                    .limit(1)
                    .execute()
                )

                invoice = AppointmentService._single(
                    invoice_response
                )

                if not invoice:
                    continue

                if Decimal(
                    str(invoice.get("amount_paid", 0))
                ) != Decimal("0.00"):
                    return False

                if invoice["invoice_status"] == "issued":
                    BillingService.cancel_invoice(
                        hospital_id,
                        invoice_id
                    )

                elif invoice["invoice_status"] == "draft":
                    (
                        client
                        .table("invoice_items")
                        .delete()
                        .eq("invoice_id", invoice_id)
                        .eq("hospital_id", hospital_id)
                        .execute()
                    )

                    (
                        client
                        .table("invoices")
                        .delete()
                        .eq("id", invoice_id)
                        .eq("hospital_id", hospital_id)
                        .eq("invoice_status", "draft")
                        .execute()
                    )

                else:
                    return False

            (
                client
                .table("appointments")
                .delete()
                .eq("id", appointment_id)
                .eq("hospital_id", hospital_id)
                .eq("payment_status", "pending")
                .execute()
            )

            return True

        except Exception:
            return False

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
        if appointment_type == "emergency":
            raise ValueError(
                "Emergency cases must be assessed immediately at the nearest emergency department or by local emergency services. Do not submit an emergency as a routine appointment request."
            )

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

        # Validate the patient and doctor before creating anything.
        AppointmentService.validate_patient(
            patient_id,
            hospital_id
        )

        AppointmentService.validate_doctor(
            doctor_membership_id,
            hospital_id
        )

        # Retrieve the fee from the hospital's configuration.
        # No amount supplied by the frontend is trusted.
        fee = AppointmentService.get_service_fee(
            hospital_id,
            appointment_type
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

        client = get_supabase_admin()

        # Create the appointment first so its ID can be attached
        # to the invoice item.
        try:
            response = (
                client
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

        appointment = AppointmentService._single(response)

        if not appointment:
            raise RuntimeError(
                "Appointment could not be created"
            )

        # A request is not billable until the assigned doctor approves it.
        # The configured fee is retained only for invoice creation after approval.
        appointment["invoice"] = None
        appointment["amount_due"] = None
        appointment["currency"] = "KES"

        return appointment

    @staticmethod
    def update_appointment_status(
        appointment_id,
        hospital_id,
        new_status,
        cancellation_reason=None,
        updated_by=None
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
        updated = AppointmentService._single(response)

        if new_status == "confirmed" and updated:
            # Idempotency guard: never create a second appointment invoice.
            existing_items = (
                get_supabase_admin().table("invoice_items")
                .select("invoice_id")
                .eq("hospital_id", hospital_id)
                .eq("service_reference_id", appointment_id)
                .eq("service_type", "appointment")
                .limit(1).execute()
            ).data or []
            if not existing_items:
                fee = AppointmentService.get_service_fee(
                    hospital_id, appointment.get("appointment_type", "consultation")
                )
                try:
                    invoice = BillingService.create_invoice(
                        hospital_id=hospital_id,
                        user_id=updated_by,
                        data={
                            "patient_id": appointment["patient_id"],
                            "description": f"Approved appointment {appointment.get('appointment_number', '')}",
                            "items": [{
                                "description": "Approved appointment",
                                "service_type": "appointment",
                                "service_reference_id": appointment_id,
                                "quantity": 1,
                                "unit_price": fee["amount"]
                            }]
                        }
                    )
                    updated["invoice"] = invoice
                    updated["amount_due"] = invoice.get("balance_due")
                    updated["currency"] = invoice.get("currency", "KES")
                except Exception:
                    # Revert approval if billing could not be completed. The
                    # pending request remains available for safe retry.
                    get_supabase_admin().table("appointments").update({
                        "status": "pending"
                    }).eq("id", appointment_id).eq("hospital_id", hospital_id).execute()
                    raise

        return updated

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

        return AppointmentService._single(response)
