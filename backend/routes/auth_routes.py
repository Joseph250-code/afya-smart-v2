
from flask import Blueprint, request, jsonify, g
from services.auth_service import AuthService
from services.membership_service import MembershipService
from middleware.authentication import authentication_required


auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/register/patient")
def register_patient():
    data = request.get_json(silent=True) or {}

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")
    full_name = data.get("full_name", "").strip()
    phone = data.get("phone")

    if not email or not password or not full_name:
        return jsonify({
            "error": "Email, password and full name are required"
        }), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters"
        }), 400

    try:
        result = AuthService.register_patient(
            email,
            password,
            full_name,
            phone
        )

        return jsonify({
            "message": "Patient registration submitted",
            "user_id": result.user.id if result.user else None,
            "email_confirmation_required": result.session is None
        }), 201

    except Exception:
        return jsonify({
            "error": "Patient registration failed"
        }), 400


@auth_bp.post("/register/staff")
def register_staff():
    data = request.get_json(silent=True) or {}

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")
    full_name = data.get("full_name", "").strip()

    if not email or not password or not full_name:
        return jsonify({
            "error": "Email, password and full name are required"
        }), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters"
        }), 400

    try:
        result = AuthService.register_staff(
            email,
            password,
            full_name,
            data.get("phone")
        )

        return jsonify({
            "message": "Account created. Hospital application must be submitted and approved before staff access is granted.",
            "user_id": result.user.id if result.user else None,
            "email_confirmation_required": result.session is None
        }), 201

    except Exception:
        return jsonify({
            "error": "Staff registration failed"
        }), 400


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not email or not password:
        return jsonify({
            "error": "Email and password are required"
        }), 400

    try:
        result = AuthService.login(email, password)

        if not result.session:
            return jsonify({
                "message": "Email confirmation may be required"
            }), 403

        memberships = MembershipService.get_user_memberships(
            result.user.id
        )

        return jsonify({
            "message": "Login successful",
            "access_token": result.session.access_token,
            "refresh_token": result.session.refresh_token,
            "user": {
                "id": result.user.id,
                "email": result.user.email
            },
            "memberships": memberships
        }), 200

    except Exception:
        return jsonify({
            "error": "Invalid email or password"
        }), 401


@auth_bp.get("/me")
@authentication_required
def current_user():
    return jsonify({
        "user": {
            "id": g.current_user.id,
            "email": g.current_user.email
        }
    }), 200


@auth_bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}
    email = data.get("email", "").strip().lower()

    if not email:
        return jsonify({
            "error": "Email is required"
        }), 400

    try:
        AuthService.recover_password(email)

        return jsonify({
            "message": "If the account exists, password recovery instructions will be sent."
        }), 200

    except Exception:
        return jsonify({
            "error": "Unable to process password recovery"
        }), 400

