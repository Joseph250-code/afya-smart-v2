
import os
from datetime import timedelta

class Config:
    SECRET_KEY = os.getenv("FLASK_SECRET_KEY")
    DEBUG = os.getenv("FLASK_DEBUG", "false").lower() == "true"

    SUPABASE_URL = os.getenv("SUPABASE_URL")
    SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY")
    SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")

    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=1)

    JSON_SORT_KEYS = False
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024

    @staticmethod
    def validate():
        required = {
            "FLASK_SECRET_KEY": Config.SECRET_KEY,
            "JWT_SECRET_KEY": Config.JWT_SECRET_KEY,
            "SUPABASE_URL": Config.SUPABASE_URL,
            "SUPABASE_ANON_KEY": Config.SUPABASE_ANON_KEY,
            "SUPABASE_SERVICE_ROLE_KEY": Config.SUPABASE_SERVICE_ROLE_KEY
        }

        missing = [
            name for name, value in required.items()
            if not value
        ]

        if missing:
            raise RuntimeError(
                "Missing environment variables: " + ", ".join(missing)
            )

