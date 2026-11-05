
from supabase import create_client

from ..config import Config


class AuthService:

    @staticmethod
    def get_client():
        return create_client(
            Config.SUPABASE_URL,
            Config.SUPABASE_ANON_KEY
        )

    @staticmethod
    def register_patient(
        email,
        password,
        full_name,
        phone=None
    ):
        client = AuthService.get_client()

        return client.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name,
                    "phone": phone,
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
        client = AuthService.get_client()

        return client.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "full_name": full_name,
                    "phone": phone,
                    "account_type": "staff"
                }
            }
        })

    @staticmethod
    def login(email, password):
        client = AuthService.get_client()

        return client.auth.sign_in_with_password({
            "email": email,
            "password": password
        })

    @staticmethod
    def recover_password(email):
        client = AuthService.get_client()

        return client.auth.reset_password_for_email(email)

    @staticmethod
    def logout(access_token):
        if not access_token:
            raise ValueError("Access token is required")

        client = AuthService.get_client()

        user_response = client.auth.get_user(access_token)

        if not user_response or not user_response.user:
            raise ValueError("Invalid authentication token")

        client.auth.set_session(
            access_token,
            ""
        )

        return client.auth.sign_out()
