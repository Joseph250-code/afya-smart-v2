import requests
from supabase import create_client

from ..config import Config


class AuthService:

    @staticmethod
    def get_client():
        if not Config.SUPABASE_URL or not Config.SUPABASE_ANON_KEY:
            raise ValueError("Supabase authentication configuration is missing.")

        return create_client(
            Config.SUPABASE_URL,
            Config.SUPABASE_ANON_KEY
        )

    @staticmethod
    def normalize_email(email):
        if not email:
            raise ValueError("Email address is required.")

        normalized = email.strip().lower()

        if "@" not in normalized:
            raise ValueError("Enter a valid email address.")

        return normalized

    @staticmethod
    def validate_registration(email, password, full_name):
        AuthService.normalize_email(email)

        if not password or len(password) < 8:
            raise ValueError(
                "Password must contain at least 8 characters."
            )

        if not full_name or len(full_name.strip()) < 2:
            raise ValueError("A valid full name is required.")

    @staticmethod
    def register_patient(
        email,
        password,
        full_name,
        phone=None
    ):
        AuthService.validate_registration(
            email,
            password,
            full_name
        )

        client = AuthService.get_client()

        return client.auth.sign_up({
            "email": AuthService.normalize_email(email),
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name.strip(),
                    "phone": phone.strip() if phone else None,
                    "account_type": "patient"
                }
            }
        })

    @staticmethod
    def register_staff(
        email,
        password,
        full_name,
        phone=None
    ):
        AuthService.validate_registration(
            email,
            password,
            full_name
        )

        client = AuthService.get_client()

        return client.auth.sign_up({
            "email": AuthService.normalize_email(email),
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name.strip(),
                    "phone": phone.strip() if phone else None,
                    "account_type": "staff"
                }
            }
        })

    @staticmethod
    def login(email, password):
        if not password:
            raise ValueError("Password is required.")

        client = AuthService.get_client()

        return client.auth.sign_in_with_password({
            "email": AuthService.normalize_email(email),
            "password": password
        })

    @staticmethod
    def recover_password(email):
        client = AuthService.get_client()

        return client.auth.reset_password_for_email(
            AuthService.normalize_email(email)
        )

    @staticmethod
    def logout(access_token):
        if not access_token:
            raise ValueError("Access token is required.")

        response = requests.post(
            f"{Config.SUPABASE_URL.rstrip('/')}/auth/v1/logout",
            params={"scope": "local"},
            headers={
                "apikey": Config.SUPABASE_ANON_KEY,
                "Authorization": f"Bearer {access_token}"
            },
            timeout=15
        )

        response.raise_for_status()

        return True
