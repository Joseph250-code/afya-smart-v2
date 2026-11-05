
from ..extensions import get_supabase_admin


class PatientService:

    @staticmethod
    def validate_emergency_contacts(contacts):
        if not isinstance(contacts, list) or len(contacts) != 3:
            raise ValueError(
                "Exactly three emergency contacts are required"
            )

        validated = []

        for index, contact in enumerate(contacts, start=1):
            if not isinstance(contact, dict):
                raise ValueError("Invalid emergency contact information")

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

        patient = response.data[0]

        profile_response = (
            client
            .table("profiles")
            .select("*")
            .eq("id", patient["profile_id"])
            .limit(1)
            .execute()
        )

        contacts_response = (
            client
            .table("patient_emergency_contacts")
            .select("*")
            .eq("patient_id", patient_id)
            .order("priority")
            .execute()
        )

        patient["profile"] = (
            profile_response.data[0]
            if profile_response.data
            else None
        )

        patient["emergency_contacts"] = (
            contacts_response.data or []
        )

        return patient

    @staticmethod
    def list_patients(
        hospital_id,
        patient_status=None,
        limit=50,
        offset=0
    ):
        query = (
            get_supabase_admin()
            .table("patients")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_status:
            query = query.eq("patient_status", patient_status)

        response = query.execute()

        patients = response.data or []

        for patient in patients:
            profile_response = (
                get_supabase_admin()
                .table("profiles")
                .select("id, full_name, phone, date_of_birth, gender, profile_photo_url")
                .eq("id", patient["profile_id"])
                .limit(1)
                .execute()
            )

            patient["profile"] = (
                profile_response.data[0]
                if profile_response.data
                else None
            )

        return patients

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

        if not isinstance(patient_number, str) or not patient_number.strip():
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

        if profile_response.data[0]["account_status"] != "active":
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

