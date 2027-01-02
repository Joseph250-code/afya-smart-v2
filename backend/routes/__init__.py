from .ai_routes import ai_bp

from .admin_routes import admin_bp
from .appointment_routes import appointment_bp
from .auth_routes import auth_bp
from .billing_routes import billing_bp
from .hospital_routes import hospital_bp
from .laboratory_routes import laboratory_bp
from .medical_record_routes import medical_record_bp
from .notification_routes import notification_bp
from .patient_routes import patient_bp
from .patient_registration_routes import patient_registration_bp
from .payment_routes import payment_bp
from .pharmacy_routes import pharmacy_bp
from .platform_routes import platform_bp
from .prescription_routes import prescription_bp
from .report_routes import report_bp
from .staff_routes import staff_bp


__all__ = [
    "admin_bp",
    "ai_bp",
    "appointment_bp",
    "auth_bp",
    "billing_bp",
    "hospital_bp",
    "laboratory_bp",
    "medical_record_bp",
    "notification_bp",
    "patient_bp",
    "patient_registration_bp",
    "payment_bp",
    "pharmacy_bp",
    "platform_bp",
    "prescription_bp",
    "report_bp",
    "staff_bp",
]
