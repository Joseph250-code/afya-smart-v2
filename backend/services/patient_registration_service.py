
from datetime import datetime, timezone
from uuid import uuid4

from ..extensions import get_supabase_admin
from .patient_service import PatientService


class PatientRegistrationService:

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

    @staticmethod
    def submit_request(
        profile_id,
        hospital_id,
        emergency_contacts,
        notes=None
    ):
        client = get_supabase_admin()

        # Validate the three emergency contacts.
        contacts = PatientService.validate_emergency_contacts(
            emergency_contacts
        )

        # Confirm the patient's account exists and is active.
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

        if profile_response.data[0].get("account_status") != "active":
            raise ValueError("Your account is not active")

        # Confirm the hospital exists and accepts registrations.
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

        # Prevent registration if already a patient there.
        existing_patient = (
            client
            .table("patients")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        )

        if existing_patient.data:
            raise ValueError(
                "You are already registered at this hospital"
            )

        # Prevent duplicate pending applications.
        pending_request = (
            client
            .table("patient_registration_requests")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .eq("status", "pending")
            .limit(1)
            .execute()
        )

        if pending_request.data:
            raise ValueError(
                "You already have a pending request for this hospital"
            )

        request_data = {
            "hospital_id": hospital_id,
            "profile_id": profile_id,
            "emergency_contacts": contacts,
            "notes": notes,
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

    @staticmethod
    def list_my_requests(profile_id):
        client = get_supabase_admin()

        response = (
            client
            .table("patient_registration_requests")
            .select(
                "id, hospital_id, status, notes, "
                "patient_number, patient_id, rejection_reason, "
                "reviewed_at, created_at, updated_at"
            )
            .eq("profile_id", profile_id)
            .order("created_at", desc=True)
            .execute()
        )

        requests = response.data or []

        if not requests:
            return []

        hospital_ids = list({
            item["hospital_id"]
            for item in requests
        })

        hospitals_response = (
            client
            .table("hospitals")
            .select("id, name, slug, address, county")
            .in_("id", hospital_ids)
            .execute()
        )

        hospitals = {
            hospital["id"]: hospital
            for hospital in (hospitals_response.data or [])
        }

        for item in requests:
            item["hospital"] = hospitals.get(
                item["hospital_id"]
            )

        return requests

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
                item["profile_id"]
            )

        return requests

    @staticmethod
    def review_request(
        request_id,
        hospital_id,
        reviewer_id,
        decision,
        rejection_reason=None,
        patient_number=None
    ):
        client = get_supabase_admin()

        if decision not in {"approved", "rejected"}:
            raise ValueError("Invalid registration decision")

        # Retrieve a request belonging to this hospital.
        request_response = (
            client
            .table("patient_registration_requests")
            .select("*")
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .limit(1)
            .execute()
        )

        if not request_response.data:
            raise ValueError(
                "Pending registration request not found"
            )

        registration = request_response.data[0]

        if decision == "rejected":
            if not isinstance(rejection_reason, str) or not rejection_reason.strip():
                raise ValueError(
                    "A reason is required when rejecting a request"
                )

            update_response = (
                client
                .table("patient_registration_requests")
                .update({
                    "status": "rejected",
                    "reviewed_by": reviewer_id,
                    "reviewed_at": datetime.now(
                        timezone.utc
                    ).isoformat(),
                    "rejection_reason": rejection_reason.strip(),
                    "updated_at": datetime.now(
                        timezone.utc
                    ).isoformat()
                })
                .eq("id", request_id)
                .eq("hospital_id", hospital_id)
                .eq("status", "pending")
                .execute()
            )

            if not update_response.data:
                raise ValueError(
                    "This request has already been reviewed"
                )

            return {
                "request": update_response.data[0],
                "patient": None
            }

        # Generate a hospital-specific patient number if
        # the reviewer has not supplied one.
        if patient_number is None:
            patient_number = (
                "PAT-" + uuid4().hex[:10].upper()
            )

        if (
            not isinstance(patient_number, str)
            or not patient_number.strip()
        ):
            raise ValueError("Invalid patient number")

        # Reuse the existing patient creation workflow.
        patient = PatientService.create_patient(
            hospital_id=hospital_id,
            profile_id=registration["profile_id"],
            patient_number=patient_number.strip(),
            emergency_contacts=registration["emergency_contacts"],
            created_by=reviewer_id,
            notes=registration.get("notes")
        )

        # Mark the request as approved and link the new record.
        update_response = (
            client
            .table("patient_registration_requests")
            .update({
                "status": "approved",
                "patient_number": patient_number.strip(),
                "patient_id": patient["id"],
                "reviewed_by": reviewer_id,
                "reviewed_at": datetime.now(
                    timezone.utc
                ).isoformat(),
                "rejection_reason": None,
                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("status", "pending")
            .execute()
        )

        if not update_response.data:
            raise ValueError(
                "Patient was created, but the request could not "
                "be marked as approved. Contact an administrator."
            )

        return {
            "request": update_response.data[0],
            "patient": patient
        }
