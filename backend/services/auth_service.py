
import re
from datetime import date

from ..extensions import get_supabase_admin, get_supabase_public


class AuthService:

    VALID_GENDERS = {
        "female",
        "male",
        "other",
        "prefer_not_to_say"
    }

    VALID_LANGUAGES = {"en", "sw"}

    @staticmethod
    def _required_text(value, field, max_length=255):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{field} is required.")

        value = value.strip()

        if len(value) > max_length:
            raise ValueError(f"{field} is too long.")

        return value

    @staticmethod
    def _email(value):
        email = AuthService._required_text(
            value, "Email", 254
        ).lower()

        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise ValueError("Enter a valid email address.")

        return email

    @staticmethod
    def _password(value):
        if not isinstance(value, str) or len(value) < 8:
            raise ValueError(
                "Password must contain at least 8 characters."
            )

        if len(value) > 128:
            raise ValueError("Password is too long.")

        return value

    @staticmethod
    def _create_account(
        email,
        password,
        full_name,
        phone,
        account_type,
        profile_details=None,
        metadata_details=None
    ):
        email = AuthService._email(email)
        password = AuthService._password(password)

        full_name = AuthService._required_text(
            full_name, "Full name", 160
        )

        phone = (
            phone.strip()
            if isinstance(phone, str) and phone.strip()
            else None
        )

        profile_details = profile_details or {}
        metadata_details = metadata_details or {}

        user_metadata = {
            "full_name": full_name,
            "phone": phone,
            "account_type": account_type,
            **metadata_details
        }

        public = get_supabase_public()

        result = public.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": user_metadata
            }
        })

        user = getattr(result, "user", None)

        if not user:
            raise RuntimeError(
                "Supabase did not return a new user account."
            )

        admin = get_supabase_admin()

        if admin is None:
            raise RuntimeError(
                "Database connection is unavailable."
            )

        profile_data = {
            "id": user.id,
            "full_name": full_name,
            "phone": phone,
            "account_status": "active",
            **profile_details
        }

        admin.table("profiles").upsert(
            profile_data,
            on_conflict="id"
        ).execute()

        return result

    @staticmethod
    def register_patient(
        email,
        password,
        full_name,
        phone=None,
        date_of_birth=None,
        gender=None,
        preferred_language="en",
        needs_larger_text=False,
        terms_accepted=False
    ):
        if not terms_accepted:
            raise ValueError(
                "You must accept the terms and privacy notice."
            )

        if not date_of_birth:
            raise ValueError("Date of birth is required.")

        try:
            birth_date = date.fromisoformat(
                str(date_of_birth)
            )
        except (TypeError, ValueError):
            raise ValueError(
                "Date of birth must use YYYY-MM-DD format."
            )

        if birth_date > date.today():
            raise ValueError(
                "Date of birth cannot be in the future."
            )

        if gender not in AuthService.VALID_GENDERS:
            raise ValueError("Select a valid gender.")

        if preferred_language not in AuthService.VALID_LANGUAGES:
            raise ValueError("Select a supported language.")

        profile_details = {
            "date_of_birth": birth_date.isoformat(),
            "gender": gender,
            "preferred_language": preferred_language
        }

        metadata_details = {
            "date_of_birth": birth_date.isoformat(),
            "gender": gender,
            "preferred_language": preferred_language,
            "needs_larger_text": bool(needs_larger_text),
            "terms_accepted": True
        }

        return AuthService._create_account(
            email=email,
            password=password,
            full_name=full_name,
            phone=phone,
            account_type="patient",
            profile_details=profile_details,
            metadata_details=metadata_details
        )

    @staticmethod
    def register_staff(email, password, full_name, phone=None):
        return AuthService._create_account(
            email,
            password,
            full_name,
            phone,
            "staff"
        )

    @staticmethod
    def login(email, password):
        email = AuthService._email(email)
        password = AuthService._password(password)

        return get_supabase_public().auth.sign_in_with_password({
            "email": email,
            "password": password
        })

    @staticmethod
    def logout(access_token):
        if not access_token:
            raise ValueError(
                "An authenticated access token is required."
            )

        return get_supabase_public().auth.admin.sign_out(
            access_token
        )

    @staticmethod
    def recover_password(email):
        email = AuthService._email(email)

        return get_supabase_public().auth.reset_password_for_email(
            email
        )
