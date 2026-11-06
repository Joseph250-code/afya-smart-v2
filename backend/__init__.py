
from flask import Flask, jsonify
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
)

from .routes.hospital_routes import hospital_bp
from .routes.platform_routes import platform_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    frontend_origins = getattr(
        Config,
        "FRONTEND_URL",
        "http://localhost:5173"
    )

    if isinstance(frontend_origins, str):
        frontend_origins = [
            origin.strip()
            for origin in frontend_origins.split(",")
            if origin.strip()
        ]

    CORS(
        app,
        resources={
            r"/api/*": {
                "origins": frontend_origins,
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
        (platform_bp, "/api/platform"),
    ]

    for blueprint, prefix in blueprints:
        app.register_blueprint(
            blueprint,
            url_prefix=prefix
        )

    @app.get("/")
    def index():
        return jsonify({
            "success": True,
            "application": "Afya Smart API",
            "status": "running"
        })

    @app.get("/health")
    def health():
        return jsonify({
            "success": True,
            "status": "healthy"
        }), 200

    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({
            "success": False,
            "message": "The requested resource was not found."
        }), 404

    @app.errorhandler(500)
    def internal_error(_error):
        app.logger.exception("Unhandled application error.")
        return jsonify({
            "success": False,
            "message": "An internal server error occurred."
        }), 500

    return app
