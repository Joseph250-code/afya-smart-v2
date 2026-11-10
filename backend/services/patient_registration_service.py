
from datetime import datetime, timezone
from uuid import uuid4

from ..extensions import get_supabase_admin
from .patient_service import PatientService


class PatientRegistrationService:

    # =====================================================
    # SHARED HELPERS
    # =====================================================

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _get_existing_patient(hospital_id, profile_id):
        """
        Find an existing hospital-specific patient record.

        This supports recovery when patient creation succeeded
        but finalizing the registration request failed.
        """
        client = get_supabase_admin()

        response = (
            client
            .table("patients")
            .select(
                "id, hospital_id, profile_id, patient_number"
            )
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            return None

        return response.data[0]

    @staticmethod
    def _get_request(request_id, hospital_id):
        client = get_supabase_admin()

        response = (
            client
            .table("patient_registration_requests")
            .select("*")
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def _attach_hospital(requests):
        """
        Attach hospital information to registration requests.
        """
        if not requests:
            return []

        client = get_supabase_admin()

        hospital_ids = list({
            item["hospital_id"]
            for item in requests
            if item.get("hospital_id")
        })

        if not hospital_ids:
            return requests

        response = (
            client
            .table("hospitals")
            .select(
                "id, name, slug, address, county, country, phone"
            )
            .in_("id", hospital_ids)
            .execute()
        )

        hospitals = {
            hospital["id"]: hospital
            for hospital in (response.data or [])
        }

        for item in requests:
            item["hospital"] = hospitals.get(
                item.get("hospital_id")
            )

        return requests

    # =====================================================
    # PATIENT: AVAILABLE HOSPITALS
    # =====================================================

    @staticmethod
    def list_active_hospitals():
        client = get_supabase_admin()

        response = (
            client
            .table("hospitals")
            .select(
                "id, name, slug, address, county, country, "
                "email, phone"
            )
            .eq("status", "active")
            .order("name")
            .execute()
        )

        return response.data or []

    # =====================================================
    # PATIENT: SUBMIT REGISTRATION REQUEST
    # =====================================================

    @staticmethod
    def submit_request(
        profile_id,
        hospital_id,
        emergency_contacts,
        notes=None
    ):
        client = get_supabase_admin()

        if not profile_id:
            raise ValueError(
                "Authenticated profile is required"
            )

        if not hospital_id:
            raise ValueError("Hospital ID is required")

        contacts = PatientService.validate_emergency_contacts(
            emergency_contacts
        )

        # Confirm the general patient account exists.
        profile_response = (
            client
            .table("profiles")
            .select("id, account_status")
            .eq("id", profile_id)
            .limit(1)
            .execute()
        )

        if not profile_response.data:
            raise ValueError(
                "Patient account does not exist"
            )

        profile = profile_response.data[0]

        if profile.get("account_status") != "active":
            raise ValueError(
                "Your account is not active"
            )

        # Confirm the hospital is accepting registrations.
        hospital_response = (
            client
            .table("hospitals")
            .select("id, name, status")
            .eq("id", hospital_id)
            .eq("status", "active")
            .limit(1)
            .execute()
        )

        if not hospital_response.data:
            raise ValueError(
                "Hospital not found or not accepting registrations"
            )

        # Prevent duplicate hospital-specific patient records.
        existing_patient = (
            PatientRegistrationService._get_existing_patient(
                hospital_id,
                profile_id
            )
        )

        if existing_patient:
            raise ValueError(
                "You are already registered at this hospital"
            )

        # Prevent duplicate pending requests.
        pending_response = (
            client
            .table("patient_registration_requests")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .eq("status", "pending")
            .limit(1)
            .execute()
        )

        if pending_response.data:
            raise ValueError(
                "You already have a pending request for this hospital"
            )

        request_data = {
            "hospital_id": hospital_id,
            "profile_id": profile_id,
            "emergency_contacts": contacts,
            "notes": (
                notes.strip()
                if isinstance(notes, str)
                else None
            ),
            "status": "pending"
        }

        response = (
            client
            .table("patient_registration_requests")
            .insert(request_data)
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Unable to submit your registration request"
            )

        return response.data[0]

    # =====================================================
    # PATIENT: VIEW MY REQUESTS
    # =====================================================

    @staticmethod
    def list_my_requests(profile_id):
        client = get_supabase_admin()

        response = (
            client
            .table("patient_registration_requests")
            .select(
                "id, hospital_id, status, notes, "
                "patient_number, patient_id, rejection_reason, "
                "reviewed_by, reviewed_at, created_at, updated_at"
            )
            .eq("profile_id", profile_id)
            .order("created_at", desc=True)
            .execute()
        )

        requests = response.data or []

        return PatientRegistrationService._attach_hospital(
            requests
        )

    # =====================================================
    # HOSPITAL: LIST PENDING REQUESTS
    # =====================================================

    @staticmethod
    def list_pending_requests(hospital_id):
        client = get_supabase_admin()

        response = (
            client
            .table("patient_registration_requests")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .order("created_at")
            .execute()
        )

        requests = response.data or []

        if not requests:
            return []

        profile_ids = list({
            item["profile_id"]
            for item in requests
            if item.get("profile_id")
        })

        profiles_response = (
            client
            .table("profiles")
            .select(
                "id, full_name, phone, date_of_birth, gender"
            )
            .in_("id", profile_ids)
            .execute()
        )

        profiles = {
            profile["id"]: profile
            for profile in (profiles_response.data or [])
        }

        for item in requests:
            item["profile"] = profiles.get(
                item.get("profile_id")
            )

            # Pending requests are never marked as processing
            # through reviewed_by or reviewed_at.
            item["review_in_progress"] = False

        return PatientRegistrationService._attach_hospital(
            requests
        )

    # =====================================================
    # LOAD AND VALIDATE APPROVAL REQUEST
    # =====================================================

    @staticmethod
    def _claim_approval(
        request_id,
        hospital_id,
        reviewer_id
    ):
        """
        Load a pending request before approval.

        IMPORTANT:
        Do not write reviewed_by or reviewed_at while the
        request is pending.

        The database valid_review_state constraint requires
        review information to be written together with the
        final approved or rejected status.
        """
        registration = (
            PatientRegistrationService._get_request(
                request_id,
                hospital_id
            )
        )

        if not registration:
            raise ValueError(
                "Registration request not found"
            )

        if registration.get("status") != "pending":
            raise ValueError(
                "This registration request has already been reviewed"
            )

        if (
            registration.get("reviewed_by")
            or registration.get("reviewed_at")
        ):
            raise ValueError(
                "This pending request has inconsistent review information. "
                "It cannot be approved safely."
            )

        if not registration.get("profile_id"):
            raise ValueError(
                "The registration request has no linked patient profile"
            )

        return registration

    # =====================================================
    # REJECT REGISTRATION REQUEST
    # =====================================================

    @staticmethod
    def _reject_request(
        request_id,
        hospital_id,
        reviewer_id,
        rejection_reason
    ):
        client = get_supabase_admin()

        if (
            not isinstance(rejection_reason, str)
            or not rejection_reason.strip()
        ):
            raise ValueError(
                "A reason is required when rejecting a request"
            )

        registration = (
            PatientRegistrationService._get_request(
                request_id,
                hospital_id
            )
        )

        if not registration:
            raise ValueError(
                "Registration request not found"
            )

        if registration.get("status") != "pending":
            raise ValueError(
                "This registration request has already been reviewed"
            )

        if (
            registration.get("reviewed_by")
            or registration.get("reviewed_at")
        ):
            raise ValueError(
                "This request has inconsistent review information"
            )

        now = PatientRegistrationService._now()

        response = (
            client
            .table("patient_registration_requests")
            .update({
                "status": "rejected",
                "reviewed_by": reviewer_id,
                "reviewed_at": now,
                "rejection_reason": rejection_reason.strip(),
                "patient_id": None,
                "patient_number": None,
                "updated_at": now
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .is_("reviewed_at", "null")
            .execute()
        )

        if not response.data:
            raise ValueError(
                "This request has already been reviewed. "
                "Refresh the request list."
            )

        return {
            "request": response.data[0],
            "patient": None
        }

    # =====================================================
    # APPROVE REGISTRATION REQUEST
    # =====================================================

    @staticmethod
    def _approve_request(
        request_id,
        hospital_id,
        reviewer_id,
        patient_number=None
    ):
        client = get_supabase_admin()

        # Validate the optional patient number before making changes.
        if patient_number is not None:
            if (
                not isinstance(patient_number, str)
                or not patient_number.strip()
            ):
                raise ValueError(
                    "Invalid patient number"
                )

            patient_number = patient_number.strip()

        # Load the pending request without changing its review fields.
        registration = (
            PatientRegistrationService._claim_approval(
                request_id=request_id,
                hospital_id=hospital_id,
                reviewer_id=reviewer_id
            )
        )

        profile_id = registration["profile_id"]

        # Check for a patient created during an earlier attempt.
        existing_patient = (
            PatientRegistrationService._get_existing_patient(
                hospital_id,
                profile_id
            )
        )

        if existing_patient:
            patient_id = existing_patient["id"]

            final_patient_number = (
                existing_patient.get("patient_number")
            )

            if not final_patient_number:
                raise ValueError(
                    "An existing patient record was found without "
                    "a patient number. Resolve that record before "
                    "approving this request."
                )

        else:
            final_patient_number = (
                patient_number
                if patient_number is not None
                else "PAT-" + uuid4().hex[:10].upper()
            )

            try:
                patient = PatientService.create_patient(
                    hospital_id=hospital_id,
                    profile_id=profile_id,
                    patient_number=final_patient_number,
                    emergency_contacts=registration.get(
                        "emergency_contacts"
                    ),
                    created_by=reviewer_id,
                    notes=registration.get("notes")
                )

                if not patient or not patient.get("id"):
                    raise ValueError(
                        "Patient creation did not return a valid record"
                    )

                patient_id = patient["id"]

                final_patient_number = patient.get(
                    "patient_number",
                    final_patient_number
                )

            except Exception:
                # Patient creation may have succeeded before a later
                # operation failed. Check before returning the error.
                recovered_patient = (
                    PatientRegistrationService._get_existing_patient(
                        hospital_id,
                        profile_id
                    )
                )

                if not recovered_patient:
                    raise

                patient_id = recovered_patient["id"]

                final_patient_number = recovered_patient.get(
                    "patient_number"
                )

                if not final_patient_number:
                    raise ValueError(
                        "A patient record was created, but its patient "
                        "number could not be recovered. The registration "
                        "request remains pending for recovery."
                    )

        # Retrieve the complete patient record, including contacts.
        patient = PatientService.get_patient(
            patient_id,
            hospital_id
        )

        if not patient:
            raise ValueError(
                "The patient record exists but could not be retrieved. "
                "The registration request remains pending. "
                "Retry approval using the same reviewer account."
            )

        now = PatientRegistrationService._now()

        # Finalize the request in ONE update.
        # This satisfies valid_review_state because status and
        # review information are changed together.
        update_response = (
            client
            .table("patient_registration_requests")
            .update({
                "status": "approved",
                "patient_number": final_patient_number,
                "patient_id": patient_id,
                "reviewed_by": reviewer_id,
                "reviewed_at": now,
                "rejection_reason": None,
                "updated_at": now
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .is_("reviewed_at", "null")
            .execute()
        )

        if not update_response.data:
            # Keep the patient record. A subsequent approval attempt
            # will find and reuse it instead of creating another one.
            raise ValueError(
                "The patient record exists, but the registration "
                "request could not be finalized. Refresh and retry "
                "using the same reviewer account."
            )

        return {
            "request": update_response.data[0],
            "patient": patient
        }

    # =====================================================
    # REVIEW REGISTRATION REQUEST
    # =====================================================

    @staticmethod
    def review_request(
        request_id,
        hospital_id,
        reviewer_id,
        decision,
        rejection_reason=None,
        patient_number=None
    ):
        if decision not in {"approved", "rejected"}:
            raise ValueError(
                "Decision must be either approved or rejected"
            )

        if not request_id:
            raise ValueError(
                "Registration request ID is required"
            )

        if not hospital_id:
            raise ValueError(
                "Hospital ID is required"
            )

        if not reviewer_id:
            raise ValueError(
                "Reviewer identity is required"
            )

        if decision == "rejected":
            return PatientRegistrationService._reject_request(
                request_id=request_id,
                hospital_id=hospital_id,
                reviewer_id=reviewer_id,
                rejection_reason=rejection_reason
            )

        return PatientRegistrationService._approve_request(
            request_id=request_id,
            hospital_id=hospital_id,
            reviewer_id=reviewer_id,
            patient_number=patient_number
        )
