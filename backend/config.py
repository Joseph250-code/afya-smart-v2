
import os
from datetime import timedelta


class Config:
    SECRET_KEY = os.getenv("FLASK_SECRET_KEY")
    DEBUG = os.getenv("FLASK_DEBUG", "false").lower() == "true"

    # Frontend origins allowed to communicate with the backend.
    FRONTEND_URL = os.getenv(
        "FRONTEND_URL",
        "https://afya-smart-cg0r.onrender.com",
    )

    SUPABASE_URL = os.getenv("SUPABASE_URL")
    SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
    SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=1)

    # M-Pesa configuration
    MPESA_ENVIRONMENT = os.getenv(
        "MPESA_ENVIRONMENT",
        "sandbox",
    ).lower()

    MPESA_CONSUMER_KEY = os.getenv("MPESA_CONSUMER_KEY")
    MPESA_CONSUMER_SECRET = os.getenv("MPESA_CONSUMER_SECRET")
    MPESA_SHORTCODE = os.getenv("MPESA_SHORTCODE")
    MPESA_PASSKEY = os.getenv("MPESA_PASSKEY")
    MPESA_CALLBACK_URL = os.getenv("MPESA_CALLBACK_URL")
    MPESA_CALLBACK_TOKEN = os.getenv("MPESA_CALLBACK_TOKEN")

    MPESA_TRANSACTION_TYPE = os.getenv(
        "MPESA_TRANSACTION_TYPE",
        "CustomerPayBillOnline",
    )

    MPESA_BASE_URL = {
        "sandbox": "https://sandbox.safaricom.co.ke",
        "production": "https://api.safaricom.co.ke",
    }.get(MPESA_ENVIRONMENT)

    JSON_SORT_KEYS = False
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024

    @classmethod
    def validate(cls):
        required = {
            "FLASK_SECRET_KEY": cls.SECRET_KEY,
            "SUPABASE_URL": cls.SUPABASE_URL,
            "SUPABASE_ANON_KEY": cls.SUPABASE_ANON_KEY,
            "SUPABASE_SERVICE_ROLE_KEY": cls.SUPABASE_SERVICE_ROLE_KEY,
        }

        missing = [
            key
            for key, value in required.items()
            if not value
        ]

        if missing:
            raise RuntimeError(
                "Missing environment variables: " + ", ".join(missing)
            )

        if cls.MPESA_ENVIRONMENT not in {"sandbox", "production"}:
            raise RuntimeError(
                "MPESA_ENVIRONMENT must be sandbox or production."
            )

        if cls.MPESA_ENVIRONMENT == "production":
            mpesa_required = {
                "MPESA_CONSUMER_KEY": cls.MPESA_CONSUMER_KEY,
                "MPESA_CONSUMER_SECRET": cls.MPESA_CONSUMER_SECRET,
                "MPESA_SHORTCODE": cls.MPESA_SHORTCODE,
                "MPESA_PASSKEY": cls.MPESA_PASSKEY,
                "MPESA_CALLBACK_URL": cls.MPESA_CALLBACK_URL,
                "MPESA_CALLBACK_TOKEN": cls.MPESA_CALLBACK_TOKEN,
            }

            missing_mpesa = [
                key
                for key, value in mpesa_required.items()
                if not value
            ]

            if missing_mpesa:
                raise RuntimeError(
                    "Missing production M-Pesa variables: "
                    + ", ".join(missing_mpesa)
                )
