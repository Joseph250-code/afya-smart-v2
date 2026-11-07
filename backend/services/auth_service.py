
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
                "data": metadata
            }
        })

        user = getattr(response, "user", None)
        user_id = getattr(user, "id", None)

        if not user_id:
            raise ValueError(
                "Account registration failed. "
                "The email may already be registered."
            )

        profile_data = {
            "id": user_id,
            "full_name": full_name,
            "phone": phone,
            "account_status": "active",
            **profile_details,
        }

        admin_client.table("profiles").upsert(
            profile_data,
            on_conflict="id"
        ).execute()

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
    def register_staff(email, password, full_name, phone):
        return AuthService._create_account(
            email=email,
            password=password,
            full_name=full_name,
            phone=phone,
            account_type="staff",
        )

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
