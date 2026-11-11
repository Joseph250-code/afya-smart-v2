
from ..extensions import get_supabase_admin


class PatientService:

    # =====================================================
    # EMERGENCY CONTACT VALIDATION
    # =====================================================

    @staticmethod
    def validate_emergency_contacts(contacts):
        if not isinstance(contacts, list) or len(contacts) != 3:
            raise ValueError(
                "Exactly three emergency contacts are required"
            )

        validated = []

        for index, contact in enumerate(contacts, start=1):
            if not isinstance(contact, dict):
                raise ValueError(
                    "Invalid emergency contact information"
                )

            name = contact.get("contact_name")
            relationship = contact.get("relationship")
            phone = contact.get("phone")

            if not all(
                isinstance(value, str) and value.strip()
                for value in [name, relationship, phone]
            ):
                raise ValueError(
                    "Each emergency contact requires a name, relationship and phone number"
                )

            validated.append({
                "contact_name": name.strip(),
                "relationship": relationship.strip(),
                "phone": phone.strip(),
                "email": contact.get("email"),
                "priority": index,
                "notes": contact.get("notes")
            })

        return validated

    # =====================================================
    # AUTH USER EMAIL LOOKUP
    # =====================================================

    @staticmethod
    def _get_auth_user_email(client, profile_id):
        """
        Retrieve the email belonging to a Supabase Auth user.

        profiles.id is linked to auth.users.id, so profile_id
        is used to retrieve the correct authentication account.

        Returns None if the Auth user cannot be retrieved.
        """

        if not profile_id:
            return None

        try:
            response = (
                client
                .auth
                .admin
                .get_user_by_id(str(profile_id))
            )

            # Supabase Python versions may return a response
            # containing .user or the user object directly.
            user = getattr(
                response,
                "user",
                None
            )

            if user is None and isinstance(response, dict):
                user = response.get("user", response)

            if user is None:
                return None

            if isinstance(user, dict):
                email = user.get("email")
            else:
                email = getattr(
                    user,
                    "email",
                    None
                )

            return (
                email.strip()
                if isinstance(email, str) and email.strip()
                else None
            )

        except Exception:
            # Do not fail the entire patient listing because
            # one authentication email lookup failed.
            return None

    # =====================================================
    # PROFILE ENRICHMENT
    # =====================================================

    @staticmethod
    def _attach_profile(patient, profile, email=None):
        patient = dict(patient)
        profile = dict(profile) if profile else {}

        # Attach the actual Supabase Auth email.
        profile["email"] = email

        # Keep the nested profile for frontend compatibility.
        patient["profile"] = profile or None

        # Flatten profile fields for frontend table access.
        patient["full_name"] = profile.get("full_name")
        patient["patient_name"] = profile.get("full_name")
        patient["name"] = profile.get("full_name")
        patient["phone"] = profile.get("phone")
        patient["email"] = email

        patient["date_of_birth"] = profile.get(
            "date_of_birth"
        )

        patient["gender"] = profile.get("gender")

        patient["profile_photo_url"] = profile.get(
            "profile_photo_url"
        )

        # Include the actual profile account status.
        patient["account_status"] = profile.get(
            "account_status"
        )

        # Preserve the patient's own registration status separately.
        patient["status"] = patient.get("patient_status")

        return patient

    # =====================================================
    # ENRICH MULTIPLE PATIENTS
    # =====================================================

    @staticmethod
    def _enrich_patients(patients):
        if not patients:
            return []

        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Supabase service is unavailable"
            )

        profile_ids = list({
            str(patient.get("profile_id"))
            for patient in patients
            if patient.get("profile_id")
        })

        profiles_by_id = {}
        emails_by_id = {}

        # ---------------------------------------------
        # FETCH PROFILES
        # ---------------------------------------------

        if profile_ids:
            profiles_response = (
                client
                .table("profiles")
                .select(
                    "id, full_name, phone, date_of_birth, "
                    "gender, profile_photo_url, account_status"
                )
                .in_("id", profile_ids)
                .execute()
            )

            profiles_by_id = {
                str(profile["id"]): profile
                for profile in (profiles_response.data or [])
                if profile.get("id")
            }

            # -----------------------------------------
            # FETCH AUTH EMAILS
            # -----------------------------------------
            #
            # Each profile ID corresponds to an Auth user ID.
            # Emails are retrieved from Supabase Auth Admin,
            # not from the profiles table.
            #
            # This avoids querying a column that may not
            # exist in the profiles schema.

            for profile_id in profile_ids:
                emails_by_id[profile_id] = (
                    PatientService._get_auth_user_email(
                        client,
                        profile_id
                    )
                )

        # ---------------------------------------------
        # BUILD ENRICHED PATIENT RESPONSE
        # ---------------------------------------------

        enriched = []

        for patient in patients:
            profile_id = patient.get("profile_id")

            if profile_id:
                profile_id = str(profile_id)

            profile = profiles_by_id.get(profile_id)

            email = emails_by_id.get(profile_id)

            enriched.append(
                PatientService._attach_profile(
                    patient,
                    profile,
                    email
                )
            )

        return enriched

    # =====================================================
    # GET SINGLE PATIENT
    # =====================================================

    @staticmethod
    def get_patient(patient_id, hospital_id):
        client = get_supabase_admin()

        response = (
            client
            .table("patients")
            .select("*")
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            return None

        patient = PatientService._enrich_patients(
            response.data
        )[0]

        contacts_response = (
            client
            .table("patient_emergency_contacts")
            .select("*")
            .eq("patient_id", patient_id)
            .order("priority")
            .execute()
        )

        patient["emergency_contacts"] = (
            contacts_response.data or []
        )

        return patient

    # =====================================================
    # LIST PATIENTS
    # =====================================================

    @staticmethod
    def list_patients(
        hospital_id,
        patient_status=None,
        limit=50,
        offset=0
    ):
        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Supabase service is unavailable"
            )

        query = (
            client
            .table("patients")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_status:
            query = query.eq(
                "patient_status",
                patient_status
            )

        response = query.execute()

        return PatientService._enrich_patients(
            response.data or []
        )

    # =====================================================
    # CREATE PATIENT
    # =====================================================

    @staticmethod
    def create_patient(
        hospital_id,
        profile_id,
        patient_number,
        emergency_contacts,
        created_by=None,
        notes=None
    ):
        client = get_supabase_admin()

        if (
            not isinstance(patient_number, str)
            or not patient_number.strip()
        ):
            raise ValueError("Patient number is required")

        contacts = PatientService.validate_emergency_contacts(
            emergency_contacts
        )

        profile_response = (
            client
            .table("profiles")
            .select("id, account_status")
            .eq("id", profile_id)
            .limit(1)
            .execute()
        )

        if not profile_response.data:
            raise ValueError("User profile does not exist")

        if (
            profile_response.data[0].get("account_status")
            != "active"
        ):
            raise ValueError("This user account is not active")

        existing_response = (
            client
            .table("patients")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        )

        if existing_response.data:
            raise ValueError(
                "This person is already registered at this hospital"
            )

        patient_data = {
            "hospital_id": hospital_id,
            "profile_id": profile_id,
            "patient_number": patient_number.strip(),
            "patient_status": "active",
            "created_by": created_by,
            "notes": notes
        }

        patient_response = (
            client
            .table("patients")
            .insert(patient_data)
            .execute()
        )

        if not patient_response.data:
            raise ValueError("Patient registration failed")

        patient = patient_response.data[0]

        try:
            contact_data = [
                {
                    **contact,
                    "patient_id": patient["id"]
                }
                for contact in contacts
            ]

            client.table(
                "patient_emergency_contacts"
            ).insert(contact_data).execute()

        except Exception:
            client.table("patients").delete().eq(
                "id",
                patient["id"]
            ).eq(
                "hospital_id",
                hospital_id
            ).execute()

            raise

        return PatientService.get_patient(
            patient["id"],
            hospital_id
        )

    # =====================================================
    # UPDATE EMERGENCY CONTACTS
    # =====================================================

    @staticmethod
    def update_emergency_contacts(
        patient_id,
        hospital_id,
        emergency_contacts
    ):
        client = get_supabase_admin()

        patient = PatientService.get_patient(
            patient_id,
            hospital_id
        )

        if not patient:
            raise ValueError("Patient not found")

        contacts = PatientService.validate_emergency_contacts(
            emergency_contacts
        )

        client.table(
            "patient_emergency_contacts"
        ).delete().eq(
            "patient_id",
            patient_id
        ).execute()

        contact_data = [
            {
                **contact,
                "patient_id": patient_id
            }
            for contact in contacts
        ]

        response = (
            client
            .table("patient_emergency_contacts")
            .insert(contact_data)
            .execute()
        )

        return response.data or []

    # =====================================================
    # UPDATE PATIENT STATUS
    # =====================================================

    @staticmethod
    def update_patient_status(
        patient_id,
        hospital_id,
        patient_status
    ):
        allowed_statuses = {
            "active",
            "archived",
            "deceased"
        }

        if patient_status not in allowed_statuses:
            raise ValueError("Invalid patient status")

        response = (
            get_supabase_admin()
            .table("patients")
            .update({
                "patient_status": patient_status
            })
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None

    # =====================================================
    # UPDATE PATIENT NOTES
    # =====================================================

    @staticmethod
    def update_patient_notes(
        patient_id,
        hospital_id,
        notes
    ):
        response = (
            get_supabase_admin()
            .table("patients")
            .update({
                "notes": notes
            })
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None
