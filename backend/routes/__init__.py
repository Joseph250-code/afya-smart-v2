
from .auth_routes import auth_bp
from .patient_routes import patient_bp
from .appointment_routes import appointment_bp
from .medical_record_routes import medical_record_bp
from .prescription_routes import prescription_bp
from .pharmacy_routes import pharmacy_bp
from .payment_routes import payment_bp
from .billing_routes import billing_bp
from .hospital_routes import hospital_bp
from .platform_routes import platform_bp


__all__ = [
    "auth_bp",
    "patient_bp",
    "appointment_bp",
    "medical_record_bp",
    "prescription_bp",
    "pharmacy_bp",
    "payment_bp",
    "billing_bp",
    "hospital_bp",
    "platform_bp"
]
