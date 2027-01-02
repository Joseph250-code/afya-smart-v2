from flask import Flask, jsonify
from flask_cors import CORS

from .config import Config
from .extensions import init_extensions

from .routes.subscription_routes import subscription_bp

from .routes import (
    admin_bp,
    ai_bp,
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

    # --------------------------------------------------
    # APPLICATION CONFIGURATION
    # --------------------------------------------------

    app.config.from_object(Config)
    Config.validate()
    init_extensions(app)

    # --------------------------------------------------
    # CORS CONFIGURATION
    # --------------------------------------------------

    frontend_url = (
        app.config.get("FRONTEND_URL") or ""
    ).strip().rstrip("/")

    allowed_origins = [
        # Local development
        "http://localhost:5173",
        "http://127.0.0.1:5173",

        # Production frontend
        "https://afya-smart-cg0r.onrender.com",

        # API testing tools
        "https://hoppscotch.io",
        "https://app.hoppscotch.io",
    ]

    if frontend_url:
        allowed_origins.append(frontend_url)

    allowed_origins = list(dict.fromkeys(allowed_origins))

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": allowed_origins,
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

    app.logger.info(
        "CORS allowed origins: %s",
        allowed_origins
    )

    # --------------------------------------------------
    # BLUEPRINT REGISTRATION
    # --------------------------------------------------

    blueprints = (
        (ai_bp, "/api/ai"),
        (auth_bp, "/api/auth"),
        (patient_bp, "/api/patients"),
        (patient_registration_bp, "/api/patient-registration"),
        (appointment_bp, "/api/appointments"),
        (medical_record_bp, "/api/medical-records"),
        (prescription_bp, "/api/prescriptions"),

        # pharmacy_bp already defines /api/pharmacy internally.
        (pharmacy_bp, None),

        (payment_bp, "/api/payments"),
        (billing_bp, "/api/billing"),
        (notification_bp, "/api/notifications"),
        (report_bp, "/api/reports"),
        (hospital_bp, "/api/hospitals"),
        (platform_bp, "/api/platform"),
        (admin_bp, "/api/admin"),
        (laboratory_bp, "/api/laboratory"),
        (staff_bp, "/api/staff"),
        (subscription_bp, "/api/subscriptions"),
    )

    registered_blueprints = set()

    for blueprint, prefix in blueprints:
        blueprint_name = getattr(
            blueprint,
            "name",
            repr(blueprint),
        )

        app.logger.info(
            "REGISTERING BLUEPRINT: %s | PREFIX: %s",
            blueprint_name,
            prefix,
        )

        if blueprint_name in registered_blueprints:
            raise RuntimeError(
                f"Duplicate blueprint registration detected: "
                f"{blueprint_name}"
            )

        registered_blueprints.add(blueprint_name)

        if prefix is not None:
            if (
                not isinstance(prefix, str)
                or not prefix.startswith("/")
            ):
                raise RuntimeError(
                    f"Invalid URL prefix for blueprint "
                    f"{blueprint_name}: {prefix!r}"
                )

        try:
            if prefix is None:
                app.register_blueprint(blueprint)
            else:
                app.register_blueprint(
                    blueprint,
                    url_prefix=prefix,
                )

        except Exception:
            app.logger.exception(
                "FAILED TO REGISTER BLUEPRINT: %s | PREFIX: %s",
                blueprint_name,
                prefix,
            )
            raise

    app.logger.info(
        "SUCCESSFULLY REGISTERED %s BLUEPRINTS",
        len(registered_blueprints),
    )

    # --------------------------------------------------
    # API ROOT
    # --------------------------------------------------

    @app.get("/")
    def index():
        return jsonify({
            "success": True,
            "message": "Afya Smart API is running.",
        }), 200

    # --------------------------------------------------
    # HEALTH CHECKS
    # --------------------------------------------------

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

    # --------------------------------------------------
    # ERROR HANDLERS
    # --------------------------------------------------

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
