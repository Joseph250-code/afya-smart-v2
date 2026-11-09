
from flask import Flask, jsonify
from flask_cors import CORS

from .config import Config
from .extensions import init_extensions

from .routes import (
    admin_bp,
    appointment_bp,
    auth_bp,
    billing_bp,
    hospital_bp,
    laboratory_bp,
    medical_record_bp,
    notification_bp,
    patient_bp,
    patient_registration_bp,
    payment_bp,
    pharmacy_bp,
    platform_bp,
    prescription_bp,
    report_bp,
    staff_bp,
)


def create_app():
    app = Flask(__name__)

    # Load application configuration.
    app.config.from_object(Config)

    # Validate required environment variables.
    Config.validate()

    # Initialize Supabase clients before registering routes.
    init_extensions(app)

    # Configure CORS for the Afya Smart frontend,
    # local development and Hoppscotch API testing.
    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": [
                    app.config["FRONTEND_URL"],
                    "http://localhost:5173",
                    "http://127.0.0.1:5173",
                    "https://hoppscotch.io",
                    "https://app.hoppscotch.io",
                ],
                "methods": [
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                    "OPTIONS",
                ],
                "allow_headers": [
                    "Content-Type",
                    "Authorization",
                    "Accept",
                    "Origin",
                    "X-Requested-With",
                    "X-Hospital-ID",
                ],
                "supports_credentials": True,
                "max_age": 600,
            }
        },
    )

    # Register application blueprints exactly once.
    blueprints = (
        (auth_bp, "/api/auth"),
        (patient_bp, "/api/patients"),
        (
            patient_registration_bp,
            "/api/patient-registration",
        ),
        (appointment_bp, "/api/appointments"),
        (medical_record_bp, "/api/medical-records"),
        (prescription_bp, "/api/prescriptions"),
        (pharmacy_bp, None),
        (payment_bp, None),
        (billing_bp, None),
        (notification_bp, "/api/notifications"),
        (report_bp, "/api/reports"),
        (hospital_bp, "/api/hospitals"),
        (platform_bp, "/api/platform"),
        (admin_bp, "/api/admin"),
        (laboratory_bp, "/api/laboratory"),
        (staff_bp, "/api/staff"),
    )

    for blueprint, prefix in blueprints:
        app.register_blueprint(
            blueprint,
            url_prefix=prefix,
        )

    @app.get("/")
    def index():
        return jsonify({
            "success": True,
            "message": "Afya Smart API is running.",
        }), 200

    @app.get("/health/ready")
    def readiness():
        return jsonify({
            "success": True,
            "status": "ready",
            "service": "Afya Smart API",
        }), 200

    @app.get("/health")
    def health():
        return jsonify({
            "success": True,
            "status": "healthy",
            "service": "Afya Smart API",
        }), 200

    @app.errorhandler(404)
    def not_found(error):
        return jsonify({
            "success": False,
            "message": "The requested resource was not found.",
        }), 404

    @app.errorhandler(405)
    def method_not_allowed(error):
        return jsonify({
            "success": False,
            "message": "The requested method is not allowed.",
        }), 405

    @app.errorhandler(500)
    def internal_server_error(error):
        app.logger.exception(
            "An unexpected internal server error occurred."
        )

        return jsonify({
            "success": False,
            "message": "An internal server error occurred.",
        }), 500

    return app
