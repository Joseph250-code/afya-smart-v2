
from flask import Blueprint, request, jsonify, g, current_app

from ..services.auth_service import AuthService
from ..services.membership_service import MembershipService
from ..middleware.authentication import authentication_required


auth_bp = Blueprint(
    "auth",
    __name__,
    url_prefix="/api/auth"
)


def get_string(data, field):
    value = data.get(field)

    if not isinstance(value, str):
        return ""

    return value.strip()


def get_bearer_token():
    authorization = request.headers.get("Authorization", "")
    parts = authorization.split()

    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None

    return parts[1]


@auth_bp.post("/register/patient")
def register_patient():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()
    password = data.get("password")
    full_name = get_string(data, "full_name")
    phone = get_string(data, "phone") or None

    if not email or not isinstance(password, str) or not full_name:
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

        user = getattr(result, "user", None)
        session = getattr(result, "session", None)

        if not user:
            return jsonify({
                "error": "Unable to create patient account"
            }), 400

        return jsonify({
            "message": "Patient registration successful",
            "user_id": user.id,
            "email_confirmation_required": session is None
        }), 201

    except Exception:
        current_app.logger.exception(
            "Patient registration failed"
        )

        return jsonify({
            "error": "Patient registration failed"
        }), 400


@auth_bp.post("/register/staff")
def register_staff():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()
    password = data.get("password")
    full_name = get_string(data, "full_name")
    phone = get_string(data, "phone") or None

    if not email or not isinstance(password, str) or not full_name:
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
            phone
        )

        user = getattr(result, "user", None)
        session = getattr(result, "session", None)

        if not user:
            return jsonify({
                "error": "Unable to create staff account"
            }), 400

        return jsonify({
            "message": (
                "Staff account created. Hospital application "
                "and administrator approval are required "
                "before staff access is granted."
            ),
            "user_id": user.id,
            "email_confirmation_required": session is None
        }), 201

    except Exception:
        current_app.logger.exception(
            "Staff registration failed"
        )

        return jsonify({
            "error": "Staff registration failed"
        }), 400


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()
    password = data.get("password")

    if not email or not isinstance(password, str) or not password:
        return jsonify({
            "error": "Email and password are required"
        }), 400

    try:
        result = AuthService.login(
            email,
            password
        )

        if not result.user or not result.session:
            return jsonify({
                "error": "Email confirmation may be required"
            }), 403

        memberships = MembershipService.get_user_memberships(
            result.user.id
        )

        return jsonify({
            "message": "Login successful",
            "access_token": result.session.access_token,
            "refresh_token": result.session.refresh_token,
            "token_type": "Bearer",
            "user": {
                "id": result.user.id,
                "email": result.user.email
            },
            "memberships": memberships
        }), 200

    except Exception:
        current_app.logger.exception(
            "Login failed"
        )

        return jsonify({
            "error": "Invalid email or password"
        }), 401


@auth_bp.post("/logout")
def logout():
    access_token = get_bearer_token()

    if not access_token:
        return jsonify({
            "error": "Authentication token is required"
        }), 401

    try:
        AuthService.logout(access_token)

        return jsonify({
            "message": "Logout successful"
        }), 200

    except Exception:
        current_app.logger.exception(
            "Logout failed"
        )

        return jsonify({
            "error": "Unable to complete logout"
        }), 401


@auth_bp.get("/me")
@authentication_required
def current_user():
    try:
        memberships = MembershipService.get_user_memberships(
            g.current_user.id
        )

        return jsonify({
            "user": {
                "id": g.current_user.id,
                "email": g.current_user.email
            },
            "memberships": memberships
        }), 200

    except Exception:
        current_app.logger.exception(
            "Current user retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve account details"
        }), 500


@auth_bp.get("/memberships")
@authentication_required
def get_memberships():
    try:
        memberships = MembershipService.get_user_memberships(
            g.current_user.id
        )

        return jsonify({
            "memberships": memberships
        }), 200

    except Exception:
        current_app.logger.exception(
            "Membership retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve hospital memberships"
        }), 500


@auth_bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()

    if not email:
        return jsonify({
            "error": "Email is required"
        }), 400

    try:
        AuthService.recover_password(email)

        return jsonify({
            "message": (
                "If the account exists, password recovery "
                "instructions will be sent."
            )
        }), 200

    except Exception:
        current_app.logger.exception(
            "Password recovery request failed"
        )

        return jsonify({
            "error": "Unable to process password recovery"
        }), 400
