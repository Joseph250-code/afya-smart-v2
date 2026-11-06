from flask import Flask
from flask_cors import CORS

from .config import Config
from .extensions import init_extensions
from .routes import (
    auth_bp,
    patient_bp,
    appointment_bp,
    medical_record_bp,
    prescription_bp,
    pharmacy_bp,
    payment_bp,
    billing_bp,
    hospital_bp,
    platform_bp
)


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    frontend_urls = getattr(
        Config,
        "FRONTEND_URL",
        "https://afya-smart-frontend-v2.onrender.com"
    )

    if isinstance(frontend_urls, str):
        frontend_urls = [
            url.strip()
            for url in frontend_urls.split(",")
            if url.strip()
        ]

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": frontend_urls,
                "allow_headers": [
                    "Content-Type",
                    "Authorization"
                ],
                "methods": [
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                    "OPTIONS"
                ]
            }
        }
    )

    init_extensions(app)

    blueprints = [
        (auth_bp, "/api/auth"),
        (patient_bp, "/api/patients"),
        (appointment_bp, "/api/appointments"),
        (medical_record_bp, "/api/medical-records"),
        (prescription_bp, "/api/prescriptions"),
        (pharmacy_bp, "/api/pharmacy"),
        (payment_bp, "/api/payments"),
        (billing_bp, "/api/billing"),
        (hospital_bp, "/api/hospitals"),
        (platform_bp, "/api/platform")
    ]

    for blueprint, prefix in blueprints:
        app.register_blueprint(
            blueprint,
            url_prefix=prefix
        )

    return app
