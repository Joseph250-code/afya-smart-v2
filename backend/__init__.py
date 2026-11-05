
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


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(app)

    init_extensions(app)

    app.register_blueprint(auth_bp)
    app.register_blueprint(patient_bp)
    app.register_blueprint(appointment_bp)
    app.register_blueprint(medical_record_bp)
    app.register_blueprint(prescription_bp)
    app.register_blueprint(pharmacy_bp)
    app.register_blueprint(payment_bp)
    app.register_blueprint(billing_bp)

    return app
