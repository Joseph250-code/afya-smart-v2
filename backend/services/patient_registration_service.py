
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

        This supports safe recovery when a previous approval
        attempt created the patient but failed to finish
        updating the registration request.
        """
        client = get_supabase_admin()

        response = (
            client
            .table("patients")
            .select("id, hospital_id, profile_id, patient_number")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            return None

        return response.data[0]

    @staticmethod
    def _get_request(
        request_id,
        hospital_id
    ):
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
            raise ValueError("Authenticated profile is required")

        if not hospital_id:
            raise ValueError("Hospital ID is required")

        # Validate exactly three emergency contacts.
        contacts = PatientService.validate_emergency_contacts(
            emergency_contacts
        )

        # Confirm the patient's general account exists.
        profile_response = (
            client
            .table("profiles")
            .select("id, account_status")
            .eq("id", profile_id)
            .limit(1)
            .execute()
        )

        if not profile_response.data:
            raise ValueError("Patient account does not exist")

        profile = profile_response.data[0]

        if profile.get("account_status") != "active":
            raise ValueError("Your account is not active")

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

        # Prevent a patient from registering twice at one hospital.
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

        # Prevent duplicate pending applications.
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
            "notes": notes.strip() if isinstance(notes, str) else None,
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

            # A request with reviewed_at set but still pending
            # represents an interrupted approval attempt.
            item["review_in_progress"] = bool(
                item.get("reviewed_at")
            )

        return requests

    # =====================================================
    # APPROVAL CLAIM
    # =====================================================

    @staticmethod
    def _claim_approval(
        request_id,
        hospital_id,
        reviewer_id
    ):
        """
        Claim a pending request before creating the patient.

        reviewed_at is temporarily used as a processing marker.
        A conditional update ensures that two reviewers cannot
        simultaneously claim the same unclaimed request.
        """
        client = get_supabase_admin()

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

        existing_reviewer = registration.get("reviewed_by")
        existing_review_time = registration.get("reviewed_at")

        # Allow the same reviewer to resume an interrupted approval.
        if existing_review_time:
            if str(existing_reviewer) != str(reviewer_id):
                raise ValueError(
                    "This registration request is currently being "
                    "processed by another reviewer"
                )

            return registration

        claim_time = PatientRegistrationService._now()

        claim_response = (
            client
            .table("patient_registration_requests")
            .update({
                "reviewed_by": reviewer_id,
                "reviewed_at": claim_time,
                "updated_at": claim_time
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .is_("reviewed_at", "null")
            .execute()
        )

        if not claim_response.data:
            raise ValueError(
                "This registration request has already been "
                "claimed or reviewed. Refresh the request list."
            )

        return claim_response.data[0]

    # =====================================================
    # RELEASE FAILED APPROVAL CLAIM
    # =====================================================

    @staticmethod
    def _release_approval_claim(
        request_id,
        hospital_id,
        reviewer_id
    ):
        """
        Release a request when patient creation fails and
        no patient record was created.
        """
        client = get_supabase_admin()

        client.table(
            "patient_registration_requests"
        ).update({
            "reviewed_by": None,
            "reviewed_at": None,
            "updated_at": PatientRegistrationService._now()
        }).eq(
            "id",
            request_id
        ).eq(
            "hospital_id",
            hospital_id
        ).eq(
            "status",
            "pending"
        ).eq(
            "reviewed_by",
            reviewer_id
        ).execute()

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

        if registration.get("reviewed_at"):
            raise ValueError(
                "This registration request is currently being processed"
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
                "This request has already been claimed or reviewed"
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

        # Claim the request before attempting patient creation.
        registration = (
            PatientRegistrationService._claim_approval(
                request_id=request_id,
                hospital_id=hospital_id,
                reviewer_id=reviewer_id
            )
        )

        profile_id = registration["profile_id"]

        # Check whether an earlier attempt already created the
        # hospital-specific patient record.
        existing_patient = (
            PatientRegistrationService._get_existing_patient(
                hospital_id,
                profile_id
            )
        )

        if existing_patient:
            # Reuse the existing record instead of creating
            # a duplicate patient.
            patient_id = existing_patient["id"]

            final_patient_number = (
                existing_patient.get("patient_number")
            )

            if not final_patient_number:
                raise ValueError(
                    "An existing patient record was found without "
                    "a patient number. Please resolve that record "
                    "before approving this request."
                )

        else:
            if patient_number is None:
                final_patient_number = (
                    "PAT-" + uuid4().hex[:10].upper()
                )
            else:
                if (
                    not isinstance(patient_number, str)
                    or not patient_number.strip()
                ):
                    raise ValueError("Invalid patient number")

                final_patient_number = patient_number.strip()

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

                # Use the actual patient number returned by the service.
                final_patient_number = patient.get(
                    "patient_number",
                    final_patient_number
                )

            except Exception:
                # PatientService may have successfully inserted
                # the patient before a later operation failed.
                # Check before releasing the approval claim.
                recovered_patient = (
                    PatientRegistrationService._get_existing_patient(
                        hospital_id,
                        profile_id
                    )
                )

                if recovered_patient:
                    patient_id = recovered_patient["id"]
                    final_patient_number = recovered_patient.get(
                        "patient_number"
                    )

                    if not final_patient_number:
                        raise ValueError(
                            "A patient record was created, but its "
                            "patient number could not be recovered. "
                            "The request remains reserved for recovery."
                        )

                else:
                    PatientRegistrationService._release_approval_claim(
                        request_id=request_id,
                        hospital_id=hospital_id,
                        reviewer_id=reviewer_id
                    )

                    raise

        # Fetch the full patient record, including contacts.
        patient = PatientService.get_patient(
            patient_id,
            hospital_id
        )

        if not patient:
            raise ValueError(
                "Patient record exists but could not be retrieved. "
                "The registration request remains reserved for recovery."
            )

        # Complete the request only after the patient record exists.
        now = PatientRegistrationService._now()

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
            .eq("reviewed_by", reviewer_id)
            .execute()
        )

        if not update_response.data:
            # Do not delete a valid patient record here. The
            # request can be recovered by the same reviewer.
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
            raise ValueError("Registration request ID is required")

        if not hospital_id:
            raise ValueError("Hospital ID is required")

        if not reviewer_id:
            raise ValueError("Reviewer identity is required")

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
