
from flask import Blueprint, request, jsonify, g, current_app

from ..services.auth_service import AuthService
from ..middleware.authentication import authentication_required
from ..extensions import get_supabase_admin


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


def get_database():
    return get_supabase_admin()


def get_current_user_id():
    return str(
        getattr(g, "current_user_id", None)
        or getattr(g.current_user, "id", "")
    )


def get_user_profile(user_id):
    result = (
        get_database()
        .table("profiles")
        .select(
            "id,full_name,phone,date_of_birth,gender,"
            "profile_photo_url,preferred_language,account_status"
        )
        .eq("id", user_id)
        .maybe_single()
        .execute()
    )

    return result.data or {}


def get_user_memberships(user_id):
    result = (
        get_database()
        .table("hospital_memberships")
        .select(
            "id,user_id,hospital_id,role_id,"
            "membership_status,is_primary"
        )
        .eq("user_id", user_id)
        .execute()
    )

    memberships = result.data or []
    formatted_memberships = []

    for membership in memberships:
        role = None
        hospital = None

        role_id = membership.get("role_id")
        hospital_id = membership.get("hospital_id")

        if role_id:
            role_result = (
                get_database()
                .table("roles")
                .select("id,code,name,role_scope")
                .eq("id", role_id)
                .maybe_single()
                .execute()
            )

            role = role_result.data

        if hospital_id:
            hospital_result = (
                get_database()
                .table("hospitals")
                .select("id,name,slug,status")
                .eq("id", hospital_id)
                .maybe_single()
                .execute()
            )

            hospital = hospital_result.data

        formatted_memberships.append({
            **membership,
            "role": role,
            "hospital": hospital
        })

    return formatted_memberships


def get_primary_membership(memberships):
    active_memberships = [
        membership
        for membership in memberships
        if membership.get("membership_status") == "active"
    ]

    primary_memberships = [
        membership
        for membership in active_memberships
        if membership.get("is_primary") is True
    ]

    if primary_memberships:
        return primary_memberships[0]

    if active_memberships:
        return active_memberships[0]

    if memberships:
        return memberships[0]

    return None


def is_platform_admin(user_id):
    result = (
        get_database()
        .table("platform_admin_assignments")
        .select("profile_id")
        .eq("profile_id", user_id)
        .limit(1)
        .execute()
    )

    return bool(result.data)


def build_user_response(user):
    user_id = str(user.id)

    profile = get_user_profile(user_id)
    memberships = get_user_memberships(user_id)
    current_membership = get_primary_membership(memberships)

    platform_admin = is_platform_admin(user_id)

    return {
        "id": user_id,
        "email": getattr(user, "email", None),
        "full_name": profile.get("full_name"),
        "phone": profile.get("phone"),
        "date_of_birth": profile.get("date_of_birth"),
        "gender": profile.get("gender"),
        "profile_photo_url": profile.get("profile_photo_url"),
        "preferred_language": profile.get("preferred_language", "en"),
        "account_status": profile.get("account_status", "active"),
        "is_platform_admin": platform_admin,
        "memberships": memberships,
        "current_membership": current_membership,
        "hospital": (
            current_membership.get("hospital")
            if current_membership
            else None
        )
    }


@auth_bp.post("/register/patient")
def register_patient():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()
    password = data.get("password")
    full_name = get_string(data, "full_name")
    phone = get_string(data, "phone") or None

    if not email or not isinstance(password, str) or not full_name:
        return jsonify({
            "error": "Email, password and full name are required."
        }), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters."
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
                "error": "Unable to create patient account."
            }), 400

        return jsonify({
            "message": "Patient registration successful.",
            "user_id": str(user.id),
            "email_confirmation_required": session is None
        }), 201

    except Exception:
        current_app.logger.exception(
            "Patient registration failed."
        )

        return jsonify({
            "error": "Patient registration failed."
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
            "error": "Email, password and full name are required."
        }), 400

    if len(password) < 8:
        return jsonify({
            "error": "Password must contain at least 8 characters."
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
                "error": "Unable to create staff account."
            }), 400

        return jsonify({
            "message": (
                "Staff account created. Hospital application and "
                "administrator approval are required before "
                "professional access is granted."
            ),
            "user_id": str(user.id),
            "email_confirmation_required": session is None
        }), 201

    except Exception:
        current_app.logger.exception(
            "Staff registration failed."
        )

        return jsonify({
            "error": "Staff registration failed."
        }), 400


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()
    password = data.get("password")

    if not email or not isinstance(password, str) or not password:
        return jsonify({
            "error": "Email and password are required."
        }), 400

    try:
        result = AuthService.login(email, password)

        if not result.user or not result.session:
            return jsonify({
                "error": "Email confirmation may be required."
            }), 403

        user_data = build_user_response(result.user)

        return jsonify({
            "message": "Login successful.",
            "access_token": result.session.access_token,
            "refresh_token": result.session.refresh_token,
            "token_type": "Bearer",
            "user": user_data
        }), 200

    except Exception:
        current_app.logger.exception(
            "Login failed."
        )

        return jsonify({
            "error": "Invalid email or password."
        }), 401


@auth_bp.post("/logout")
@authentication_required
def logout():
    access_token = get_bearer_token()

    if not access_token:
        return jsonify({
            "error": "Authentication token is required."
        }), 401

    try:
        AuthService.logout(access_token)

        return jsonify({
            "message": "Logout successful."
        }), 200

    except Exception:
        current_app.logger.exception(
            "Logout failed."
        )

        return jsonify({
            "error": "Unable to complete logout."
        }), 401


@auth_bp.get("/me")
@authentication_required
def current_user():
    try:
        user_id = get_current_user_id()

        user_data = build_user_response(g.current_user)

        return jsonify({
            "user": user_data,
            "memberships": user_data["memberships"],
            "current_membership": user_data["current_membership"],
            "hospital": user_data["hospital"]
        }), 200

    except Exception:
        current_app.logger.exception(
            "Current user retrieval failed."
        )

        return jsonify({
            "error": "Unable to retrieve account details."
        }), 500


@auth_bp.get("/memberships")
@authentication_required
def get_memberships():
    try:
        user_id = get_current_user_id()
        memberships = get_user_memberships(user_id)

        return jsonify({
            "memberships": memberships,
            "current_membership": get_primary_membership(memberships)
        }), 200

    except Exception:
        current_app.logger.exception(
            "Membership retrieval failed."
        )

        return jsonify({
            "error": "Unable to retrieve hospital memberships."
        }), 500


@auth_bp.post("/forgot-password")
def forgot_password():
    data = request.get_json(silent=True) or {}

    email = get_string(data, "email").lower()

    if not email:
        return jsonify({
            "error": "Email is required."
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
            "Password recovery request failed."
        )

        return jsonify({
            "error": "Unable to process password recovery."
        }), 400
