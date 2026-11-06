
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
    billing_bp
)
from .routes.hospital_routes import hospital_bp
from .routes.platform_routes import platform_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(app)

    init_extensions(app)

    blueprints = [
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
    ]

    for blueprint in blueprints:
        app.register_blueprint(blueprint)

    return app
