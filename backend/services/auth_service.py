import re

from ..extensions import get_supabase_admin, get_supabase_public


class AuthService:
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
        email = AuthService._required_text(value, "Email", 254).lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
            raise ValueError("Enter a valid email address.")
        return email

    @staticmethod
    def _password(value):
        if not isinstance(value, str) or len(value) < 8:
            raise ValueError("Password must contain at least 8 characters.")
        if len(value) > 128:
            raise ValueError("Password is too long.")
        return value

    @staticmethod
    def _create_account(email, password, full_name, phone, account_type):
        email = AuthService._email(email)
        password = AuthService._password(password)
        full_name = AuthService._required_text(full_name, "Full name", 160)
        phone = phone.strip() if isinstance(phone, str) else None

        public = get_supabase_public()
        result = public.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name,
                    "phone": phone,
                    "account_type": account_type,
                }
            },
        })
        user = getattr(result, "user", None)
        if not user:
            raise RuntimeError("Supabase did not return a new user account.")

        # Profiles are created here as well as by any auth.users trigger.
        # Upsert makes this safe when the project's trigger already created it.
        admin = get_supabase_admin()
        admin.table("profiles").upsert({
            "id": user.id,
            "full_name": full_name,
            "phone": phone,
            "account_status": "active",
        }, on_conflict="id").execute()

        return result

    @staticmethod
    def register_patient(email, password, full_name, phone=None):
        return AuthService._create_account(
            email, password, full_name, phone, "patient"
        )

    @staticmethod
    def register_staff(email, password, full_name, phone=None):
        # Staff membership is deliberately not activated here. A staff
        # account must still request a hospital membership and be approved.
        return AuthService._create_account(
            email, password, full_name, phone, "staff"
        )

    @staticmethod
    def login(email, password):
        email = AuthService._email(email)
        password = AuthService._password(password)
        return get_supabase_public().auth.sign_in_with_password({
            "email": email,
            "password": password,
        })

    @staticmethod
    def logout(access_token):
        if not access_token:
            raise ValueError("An authenticated access token is required.")
        return get_supabase_public().auth.admin.sign_out(access_token)

    @staticmethod
    def recover_password(email):
        email = AuthService._email(email)
        return get_supabase_public().auth.reset_password_for_email(email)
