
from datetime import date, datetime, timezone
from decimal import Decimal
from uuid import uuid4

from ..extensions import get_supabase_admin
from .billing_service import BillingService
from .notification_service import NotificationService


class AppointmentService:

    VALID_TYPES = {
        "consultation",
        "follow_up",
        "emergency",
        "telemedicine"
    }

    VALID_STATUSES = {
        "pending",
        "under_review",
        "reschedule_proposed",
        "confirmed",
        "declined",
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
            .select("id, profile_id, patient_status")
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
                "Emergency cases must not wait for routine appointment approval. "
                "Go to the nearest hospital emergency department or contact local emergency services immediately."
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
        patient = AppointmentService.validate_patient(
            patient_id,
            hospital_id
        )

        doctor = AppointmentService.validate_doctor(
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

        client = get_supabase_admin()

        # Save the request without invoicing. Billing begins only after
        # the assigned doctor confirms the appointment.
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

        # Requests remain pending until the assigned doctor approves them.
        # No invoice is issued for an unapproved appointment.
        try:
            if patient.get("profile_id"):
                NotificationService.create(
                    recipient_id=patient["profile_id"],
                    hospital_id=hospital_id,
                    title="Appointment request submitted",
                    message=f"Your request {appointment_number} has been sent to the doctor for review.",
                    notification_type="appointment",
                    entity_type="appointment",
                    entity_id=appointment["id"],
                )
            if doctor.get("user_id"):
                NotificationService.create(
                    recipient_id=doctor["user_id"],
                    hospital_id=hospital_id,
                    title="New appointment request",
                    message=f"A patient has requested {appointment_day.isoformat()} at {start.strftime('%H:%M')}.",
                    notification_type="appointment",
                    entity_type="appointment",
                    entity_id=appointment["id"],
                )
        except Exception:
            # A notification outage must not undo a valid appointment request.
            pass

        return appointment

    @staticmethod
    def _verify_assigned_doctor(appointment, actor_id):
        client = get_supabase_admin()
        response = (
            client.table("hospital_memberships")
            .select("id,user_id,role_id,membership_status")
            .eq("id", appointment["doctor_membership_id"])
            .eq("hospital_id", appointment["hospital_id"])
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )
        membership = AppointmentService._single(response)
        if not membership or str(membership.get("user_id")) != str(actor_id):
            raise ValueError("Only the doctor assigned to this appointment can review it.")

        role_response = (
            client.table("roles")
            .select("code,role_scope")
            .eq("id", membership["role_id"])
            .limit(1)
            .execute()
        )
        role = AppointmentService._single(role_response)
        if not role or role.get("code") != "doctor" or role.get("role_scope") != "hospital":
            raise ValueError("Assigned doctor role could not be verified.")
        return membership

    @staticmethod
    def _create_appointment_invoice(appointment, actor_id):
        client = get_supabase_admin()
        existing_items = (
            client.table("invoice_items")
            .select("invoice_id")
            .eq("hospital_id", appointment["hospital_id"])
            .eq("service_type", "appointment")
            .eq("service_reference_id", appointment["id"])
            .limit(1)
            .execute()
        )
        if existing_items.data:
            return BillingService.get_invoice(
                appointment["hospital_id"],
                existing_items.data[0]["invoice_id"]
            )

        fee = AppointmentService.get_service_fee(
            appointment["hospital_id"],
            appointment["appointment_type"]
        )
        return BillingService.create_invoice(
            hospital_id=appointment["hospital_id"],
            user_id=actor_id,
            data={
                "patient_id": appointment["patient_id"],
                "description": (
                    f"{appointment['appointment_type'].replace('_', ' ').title()} "
                    f"appointment {appointment['appointment_number']}"
                ),
                "items": [{
                    "description": (
                        f"{appointment['appointment_type'].replace('_', ' ').title()} appointment"
                    ),
                    "service_type": "appointment",
                    "service_reference_id": appointment["id"],
                    "quantity": 1,
                    "unit_price": fee["amount"],
                }],
            },
        )

    @staticmethod
    def review_appointment(
        appointment_id,
        hospital_id,
        actor_id,
        decision,
        proposed_date=None,
        proposed_start_time=None,
        proposed_end_time=None,
        reason=None,
    ):
        appointment = AppointmentService.get_appointment(appointment_id, hospital_id)
        if not appointment:
            raise ValueError("Appointment not found")
        AppointmentService._verify_assigned_doctor(appointment, actor_id)

        if appointment.get("status") not in {"pending", "under_review"}:
            raise ValueError("This appointment is no longer awaiting doctor review.")

        client = get_supabase_admin()
        now = datetime.now(timezone.utc).isoformat()

        if decision == "approve":
            update = {
                "status": "confirmed",
                "decision_by": actor_id,
                "decision_at": now,
                "decline_reason": None,
            }
            try:
                saved = client.table("appointments").update(update).eq(
                    "id", appointment_id
                ).eq("hospital_id", hospital_id).eq(
                    "status", appointment["status"]
                ).execute()
            except Exception as error:
                message = str(error).lower()
                if "appointments_doctor_no_overlap" in message or "23p01" in message or "exclusion constraint" in message:
                    raise ValueError("The requested appointment time is no longer available.") from error
                raise
            confirmed = AppointmentService._single(saved)
            if not confirmed:
                raise ValueError("Appointment status changed. Refresh and review it again.")
            try:
                invoice = AppointmentService._create_appointment_invoice(confirmed, actor_id)
            except Exception as error:
                client.table("appointments").update({
                    "status": "pending",
                    "decision_by": None,
                    "decision_at": None,
                }).eq("id", appointment_id).eq(
                    "hospital_id", hospital_id
                ).eq("status", "confirmed").execute()
                raise RuntimeError(
                    f"Appointment could not be confirmed because its invoice could not be created: {error}"
                ) from error

            patient_response = (
                client.table("patients")
                .select("profile_id")
                .eq("id", appointment["patient_id"])
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )
            if patient_response.data:
                try:
                    NotificationService.create(
                        recipient_id=patient_response.data[0]["profile_id"],
                        hospital_id=hospital_id,
                        title="Appointment confirmed",
                        message=f"Your appointment {appointment['appointment_number']} has been approved. Your invoice is now available.",
                        notification_type="appointment",
                        entity_type="appointment",
                        entity_id=appointment_id,
                    )
                except Exception:
                    pass
            confirmed["invoice"] = invoice
            return confirmed

        if decision == "propose":
            try:
                proposed_day = date.fromisoformat(str(proposed_date))
                proposed_start = datetime.strptime(str(proposed_start_time), "%H:%M").time()
                proposed_end = datetime.strptime(str(proposed_end_time), "%H:%M").time()
            except (TypeError, ValueError):
                raise ValueError("Proposed date must use YYYY-MM-DD and times must use HH:MM.")
            if proposed_day < date.today():
                raise ValueError("Proposed appointment cannot be in the past.")
            if proposed_end <= proposed_start:
                raise ValueError("Proposed end time must be after the start time.")

            saved = client.table("appointments").update({
                "status": "reschedule_proposed",
                "proposed_appointment_date": proposed_day.isoformat(),
                "proposed_start_time": proposed_start.strftime("%H:%M:%S"),
                "proposed_end_time": proposed_end.strftime("%H:%M:%S"),
                "decision_by": actor_id,
                "decision_at": now,
                "decline_reason": None,
            }).eq("id", appointment_id).eq("hospital_id", hospital_id).execute()
            result = AppointmentService._single(saved)
            patient_response = (
                client.table("patients")
                .select("profile_id")
                .eq("id", appointment["patient_id"])
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )
            if result and patient_response.data:
                try:
                    NotificationService.create(
                        recipient_id=patient_response.data[0]["profile_id"],
                        hospital_id=hospital_id,
                        title="Alternative appointment time proposed",
                        message=f"The doctor proposed {proposed_day.isoformat()} from {proposed_start.strftime('%H:%M')} to {proposed_end.strftime('%H:%M')}. Please accept or decline this change.",
                        notification_type="appointment",
                        entity_type="appointment",
                        entity_id=appointment_id,
                    )
                except Exception:
                    pass
            return result

        if decision == "decline":
            decline_reason = str(reason or "").strip()
            if not decline_reason:
                raise ValueError("A reason is required when declining an appointment.")
            saved = client.table("appointments").update({
                "status": "declined",
                "decline_reason": decline_reason,
                "cancellation_reason": decline_reason,
                "decision_by": actor_id,
                "decision_at": now,
            }).eq("id", appointment_id).eq("hospital_id", hospital_id).execute()
            result = AppointmentService._single(saved)
            patient_response = (
                client.table("patients")
                .select("profile_id")
                .eq("id", appointment["patient_id"])
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )
            if result and patient_response.data:
                try:
                    NotificationService.create(
                        recipient_id=patient_response.data[0]["profile_id"],
                        hospital_id=hospital_id,
                        title="Appointment request declined",
                        message=f"Your appointment request {appointment['appointment_number']} was declined. Reason: {decline_reason}",
                        notification_type="appointment",
                        entity_type="appointment",
                        entity_id=appointment_id,
                    )
                except Exception:
                    pass
            return result

        raise ValueError("Decision must be approve, propose or decline.")

    @staticmethod
    def respond_to_proposal(
        appointment_id,
        hospital_id,
        patient_profile_id,
        accept,
    ):
        appointment = AppointmentService.get_appointment(appointment_id, hospital_id)
        if not appointment:
            raise ValueError("Appointment not found")

        patient_response = (
            get_supabase_admin().table("patients")
            .select("id,profile_id")
            .eq("id", appointment["patient_id"])
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )
        patient = AppointmentService._single(patient_response)
        if not patient or str(patient.get("profile_id")) != str(patient_profile_id):
            raise ValueError("Appointment not found")

        if appointment.get("status") != "reschedule_proposed":
            raise ValueError("There is no proposed time awaiting your response.")

        client = get_supabase_admin()
        if not accept:
            result = client.table("appointments").update({
                "status": "declined",
                "decline_reason": "Patient declined the proposed appointment time.",
                "proposed_appointment_date": None,
                "proposed_start_time": None,
                "proposed_end_time": None,
            }).eq("id", appointment_id).eq("hospital_id", hospital_id).execute()
            return AppointmentService._single(result)

        try:
            updated = client.table("appointments").update({
                "appointment_date": appointment["proposed_appointment_date"],
                "start_time": appointment["proposed_start_time"],
                "end_time": appointment["proposed_end_time"],
                "status": "confirmed",
                "proposed_appointment_date": None,
                "proposed_start_time": None,
                "proposed_end_time": None,
            }).eq("id", appointment_id).eq("hospital_id", hospital_id).execute()
        except Exception as error:
            message = str(error).lower()
            if "appointments_doctor_no_overlap" in message or "23p01" in message or "exclusion constraint" in message:
                raise ValueError("The proposed appointment time is no longer available. Ask the doctor for another time.") from error
            raise
        confirmed = AppointmentService._single(updated)
        if not confirmed:
            raise ValueError("Unable to confirm the proposed appointment time.")

        try:
            invoice = AppointmentService._create_appointment_invoice(
                confirmed,
                patient_profile_id
            )
        except Exception as error:
            client.table("appointments").update({
                "appointment_date": appointment["appointment_date"],
                "start_time": appointment["start_time"],
                "end_time": appointment["end_time"],
                "status": "reschedule_proposed",
                "proposed_appointment_date": appointment["proposed_appointment_date"],
                "proposed_start_time": appointment["proposed_start_time"],
                "proposed_end_time": appointment["proposed_end_time"],
            }).eq("id", appointment_id).eq("hospital_id", hospital_id).execute()
            raise RuntimeError(
                f"The proposed time could not be confirmed because billing failed: {error}"
            ) from error

        try:
            doctor_membership = (
                client.table("hospital_memberships")
                .select("user_id")
                .eq("id", appointment["doctor_membership_id"])
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )
            if doctor_membership.data:
                NotificationService.create(
                    recipient_id=doctor_membership.data[0]["user_id"],
                    hospital_id=hospital_id,
                    title="Patient accepted proposed time",
                    message=f"Patient accepted the alternative time for {appointment['appointment_number']}.",
                    notification_type="appointment",
                    entity_type="appointment",
                    entity_id=appointment_id,
                )
        except Exception:
            pass

        confirmed["invoice"] = invoice
        return confirmed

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
            "pending": {"cancelled"},
            "under_review": {"cancelled"},
            "reschedule_proposed": {"cancelled"},
            "confirmed": {"completed", "cancelled", "no_show"},
            "declined": set(),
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
        updated_appointment = AppointmentService._single(response)

        if new_status == "cancelled" and updated_appointment:
            # Cancel an unpaid appointment invoice. If any amount has already
            # been paid, retain the financial record for the hospital's
            # explicit refund/reconciliation workflow.
            try:
                invoice_items = (
                    get_supabase_admin()
                    .table("invoice_items")
                    .select("invoice_id")
                    .eq("hospital_id", hospital_id)
                    .eq("service_type", "appointment")
                    .eq("service_reference_id", appointment_id)
                    .limit(1)
                    .execute()
                )
                if invoice_items.data:
                    invoice = BillingService._invoice(
                        hospital_id,
                        invoice_items.data[0]["invoice_id"]
                    )
                    if (
                        invoice.get("invoice_status") == "issued"
                        and Decimal(str(invoice.get("amount_paid", 0))) == Decimal("0.00")
                    ):
                        BillingService.cancel_invoice(
                            hospital_id,
                            invoice["id"]
                        )
            except Exception:
                # The appointment cancellation is already saved. Keep the
                # invoice visible for manual reconciliation if cancellation
                # of the unpaid invoice cannot be completed.
                pass

        return updated_appointment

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
