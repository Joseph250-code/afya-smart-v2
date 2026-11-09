
import os
import re
from datetime import date

from backend.extensions import (
    get_supabase_admin,
    get_supabase_public,
)


VALID_GENDERS = {
    "female",
    "male",
    "other",
    "prefer_not_to_say",
}

VALID_LANGUAGES = {
    "en",
    "sw",
}


class AuthService:

    @staticmethod
    def _required_text(value, field_name):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field_name} is required.")

        return value.strip()

    @staticmethod
    def _email(value):
        email = AuthService._required_text(value, "Email").lower()

        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            raise ValueError("Please provide a valid email address.")

        return email

    @staticmethod
    def _password(value):
        if not isinstance(value, str) or len(value) < 8:
            raise ValueError("Password must contain at least 8 characters.")

        return value

    @staticmethod
    def _validate_date_of_birth(value):
        value = AuthService._required_text(value, "Date of birth")

        try:
            birth_date = date.fromisoformat(value)
        except ValueError:
            raise ValueError(
                "Date of birth must be in YYYY-MM-DD format."
            )

        if birth_date >= date.today():
            raise ValueError("Date of birth must be in the past.")

        return birth_date.isoformat()

    @staticmethod
    def _validate_gender(value):
        value = AuthService._required_text(value, "Gender").lower()

        if value not in VALID_GENDERS:
            raise ValueError("Please select a valid gender.")

        return value

    @staticmethod
    def _validate_language(value):
        value = AuthService._required_text(
            value,
            "Preferred language"
        ).lower()

        if value not in VALID_LANGUAGES:
            raise ValueError(
                "Supported languages are English and Swahili."
            )

        return value

    @staticmethod
    def _create_account(
        email,
        password,
        full_name,
        phone,
        account_type,
        profile_details=None,
        metadata_details=None,
    ):
        email = AuthService._email(email)
        password = AuthService._password(password)
        full_name = AuthService._required_text(full_name, "Full name")
        phone = AuthService._required_text(phone, "Phone number")

        profile_details = profile_details or {}
        metadata_details = metadata_details or {}

        public_client = get_supabase_public()
        admin_client = get_supabase_admin()

        metadata = {
            "full_name": full_name,
            "phone": phone,
            "account_type": account_type,
            **metadata_details,
        }

        response = public_client.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": metadata,
                "email_redirect_to": (
                    os.getenv("AUTH_REDIRECT_URL")
                    or f"{os.getenv('FRONTEND_URL', 'https://afya-smart-cg0r.onrender.com').rstrip('/')}/login"
                )
            }
        })

        user = getattr(response, "user", None)
        user_id = getattr(user, "id", None)

        if not user_id:
            raise ValueError(
                "Account registration failed. The email may already be registered."
            )

        identities = getattr(user, "identities", None)
        if identities is not None and len(identities) == 0:
            raise ValueError("An account with this email address already exists.")

        profile_data = {
            "id": user_id,
            "full_name": full_name,
            "phone": phone,
            "account_status": "active",
            **profile_details,
        }

        existing_profile = (
            admin_client.table("profiles").select("id")
            .eq("id", user_id).limit(1).execute()
        ).data or []
        if not existing_profile:
            admin_client.table("profiles").insert(profile_data).execute()

        return {
            "user_id": user_id,
            "email": email,
            "full_name": full_name,
            "phone": phone,
            "account_type": account_type,
            "email_confirmation_required": True,
        }

    @staticmethod
    def register_patient(
        email,
        password,
        full_name,
        phone,
        date_of_birth,
        gender,
        preferred_language="en",
        needs_larger_text=False,
        terms_accepted=False,
    ):
        """
        Creates a general Afya Smart patient account.

        Does not create a hospital-specific patient record.
        That record is created when the patient joins a hospital
        or is registered by hospital staff.
        """

        if terms_accepted is not True:
            raise ValueError(
                "You must accept the terms and conditions."
            )

        date_of_birth = AuthService._validate_date_of_birth(
            date_of_birth
        )

        gender = AuthService._validate_gender(gender)

        preferred_language = AuthService._validate_language(
            preferred_language
        )

        if not isinstance(needs_larger_text, bool):
            raise ValueError(
                "The larger text preference must be true or false."
            )

        profile_details = {
            "date_of_birth": date_of_birth,
            "gender": gender,
            "preferred_language": preferred_language,
        }

        metadata_details = {
            "date_of_birth": date_of_birth,
            "gender": gender,
            "preferred_language": preferred_language,
            "needs_larger_text": needs_larger_text,
            "terms_accepted": terms_accepted,
        }

        return AuthService._create_account(
            email=email,
            password=password,
            full_name=full_name,
            phone=phone,
            account_type="patient",
            profile_details=profile_details,
            metadata_details=metadata_details,
        )

    @staticmethod
    def register_staff(
        email, password, full_name, phone, hospital_id=None,
        requested_role=None, professional_registration_number=None,
        department=None
    ):
        if not hospital_id or not requested_role:
            raise ValueError("Hospital and requested professional role are required.")

        allowed_roles = {
            "doctor", "nurse", "pharmacist", "lab_technician",
            "receptionist", "hospital_admin"
        }
        requested_role = str(requested_role).strip().lower()
        if requested_role not in allowed_roles:
            raise ValueError("Select a valid hospital staff role.")
        if requested_role in {"doctor", "nurse", "pharmacist", "lab_technician"} and not (
            isinstance(professional_registration_number, str)
            and professional_registration_number.strip()
        ):
            raise ValueError("Professional registration number is required for this role.")

        client = get_supabase_admin()
        hospital = (client.table("hospitals").select("id,status")
                    .eq("id", hospital_id).limit(1).execute()).data or []
        if not hospital or hospital[0].get("status") != "active":
            raise ValueError("The selected hospital does not exist or is not active.")

        role_rows = (client.table("roles").select("id,code,role_scope")
                     .eq("code", requested_role).eq("role_scope", "hospital")
                     .limit(1).execute()).data or []
        if not role_rows:
            raise RuntimeError("The selected hospital role is not configured.")

        result = AuthService._create_account(
            email=email, password=password, full_name=full_name,
            phone=phone, account_type="staff"
        )
        user_id = result["user_id"]

        existing = (client.table("hospital_memberships").select("id,membership_status")
                    .eq("hospital_id", hospital_id).eq("user_id", user_id)
                    .eq("role_id", role_rows[0]["id"]).limit(1).execute()).data or []
        if existing:
            raise ValueError("An application for this hospital role already exists.")

        membership_response = client.table("hospital_memberships").insert({
            "hospital_id": hospital_id, "user_id": user_id,
            "role_id": role_rows[0]["id"], "membership_status": "pending",
            "is_primary": False
        }).execute()
        if not membership_response.data:
            raise RuntimeError("Unable to create the pending hospital membership.")
        membership_id = membership_response.data[0]["id"]

        application_payload = {
            "membership_id": membership_id,
            "application_status": "pending"
        }
        if professional_registration_number:
            application_payload["professional_registration_number"] = str(professional_registration_number).strip()
        if department:
            application_payload["requested_department"] = str(department).strip()
        application_response = client.table("staff_applications").insert(application_payload).execute()
        if not application_response.data:
            # Keep the membership pending and non-privileged; never activate
            # access when the application record failed to persist.
            raise RuntimeError("Your account was created, but the hospital application could not be submitted. Contact the hospital administrator.")

        result["membership_id"] = membership_id
        result["application_id"] = application_response.data[0]["id"]
        return result

    @staticmethod
    def login(email, password):
        email = AuthService._email(email)
        password = AuthService._password(password)

        public_client = get_supabase_public()

        return public_client.auth.sign_in_with_password({
            "email": email,
            "password": password,
        })

    @staticmethod
    def logout():
        public_client = get_supabase_public()
        return public_client.auth.sign_out()

    @staticmethod
    def recover_password(email):
        email = AuthService._email(email)

        public_client = get_supabase_public()

        return public_client.auth.reset_password_for_email(email)
