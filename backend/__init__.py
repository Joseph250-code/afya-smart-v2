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
    patient_bp,
    payment_bp,
    pharmacy_bp,
    platform_bp,
    prescription_bp,
)


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    if not app.config.get("SECRET_KEY"):
        raise RuntimeError("FLASK_SECRET_KEY is required.")
    Config.validate()

    origins = app.config.get("FRONTEND_URL", "http://localhost:5173")
    if isinstance(origins, str):
        origins = [item.strip() for item in origins.split(",") if item.strip()]

    CORS(
        app,
        resources={r"/api/*": {"origins": origins}},
        allow_headers=["Content-Type", "Authorization"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        supports_credentials=False,
    )

    init_extensions(app)

    blueprints = (
        (auth_bp, "/api/auth"),
        (patient_bp, "/api/patients"),
        (appointment_bp, "/api/appointments"),
        (medical_record_bp, "/api/medical-records"),
        (prescription_bp, "/api/prescriptions"),
        (pharmacy_bp, "/api/pharmacy"),
        (payment_bp, "/api/payments"),
        (billing_bp, "/api/billing"),
        (hospital_bp, "/api/hospitals"),
        (platform_bp, "/api/platform"),
        (admin_bp, "/api/admin"),
        (laboratory_bp, "/api/laboratory"),
    )
    for blueprint, prefix in blueprints:
        app.register_blueprint(blueprint, url_prefix=prefix)

    @app.get("/")
    def index():
        return jsonify({
            "success": True,
            "application": "Afya Smart API",
            "status": "running",
        }), 200

    @app.get("/health")
    def health():
        return jsonify({"success": True, "status": "healthy"}), 200

    @app.get("/health/ready")
    def readiness():
        try:
            app.extensions["supabase_admin"].table("profiles").select("id").limit(1).execute()
            return jsonify({"success": True, "status": "ready"}), 200
        except Exception:
            app.logger.exception("Readiness check failed.")
            return jsonify({"success": False, "status": "not_ready"}), 503

    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({
            "success": False,
            "message": "The requested resource was not found.",
        }), 404

    @app.errorhandler(500)
    def internal_error(_error):
        app.logger.exception("Unhandled application error.")
        return jsonify({
            "success": False,
            "message": "An internal server error occurred.",
        }), 500

    return app
