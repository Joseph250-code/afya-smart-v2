
from flask import Blueprint, request, jsonify, g, current_app

from ..services.auth_service import AuthService
from ..middleware.authentication import authentication_required
from ..extensions import get_supabase_admin


auth_bp = Blueprint("auth", __name__)


def get_database():
    database = get_supabase_admin()

    if database is None:
        raise RuntimeError("Database connection is unavailable.")

    return database


def get_current_user_id():
    user = getattr(g, "current_user", None)

    if not user:
        return None

    if isinstance(user, dict):
        return user.get("id") or user.get("sub")

    return getattr(user, "id", None)


def get_current_user_email():
    user = getattr(g, "current_user", None)

    if not user:
        return None

    if isinstance(user, dict):
        return user.get("email")

    return getattr(user, "email", None)


def get_user_profile(user_id):
    response = (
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

    return response.data or {}


def get_user_memberships(user_id):
    database = get_database()

    response = (
        database
        .table("hospital_memberships")
        .select(
            "id,user_id,hospital_id,role_id,"
            "membership_status,is_primary"
        )
        .eq("user_id", user_id)
        .execute()
    )

    memberships = response.data or []
    result = []

    for membership in memberships:
        role_response = (
            database
            .table("roles")
            .select("id,code,name,role_scope")
            .eq("id", membership["role_id"])
            .maybe_single()
            .execute()
        )

        hospital_response = (
            database
            .table("hospitals")
            .select("id,name,slug,status")
            .eq("id", membership["hospital_id"])
            .maybe_single()
            .execute()
        )

        result.append({
            **membership,
            "role": role_response.data or None,
            "hospital": hospital_response.data or None
        })

    return result


def get_primary_membership(memberships):
    for membership in memberships:
        if (
            membership.get("is_primary")
            and membership.get("membership_status") == "active"
        ):
            return membership

    for membership in memberships:
        if membership.get("membership_status") == "active":
            return membership

    return memberships[0] if memberships else None


def is_platform_admin(user_id):
    try:
        response = (
            get_database()
            .table("platform_admin_assignments")
            .select("profile_id")
            .eq("profile_id", user_id)
            .limit(1)
            .execute()
        )

        if response is None:
            return False

        return bool(response.data)

    except Exception:
        current_app.logger.exception(
            "Unable to check platform administrator status for user %s",
            user_id
        )
        raise


def build_user_response(user):
    user_id = user.id

    profile = get_user_profile(user_id)
    memberships = get_user_memberships(user_id)
    current_membership = get_primary_membership(memberships)
    platform_admin = is_platform_admin(user_id)

    return {
        "id": user_id,
        "email": user.email,
        **profile,
        "is_platform_admin": platform_admin,
        "memberships": memberships,
        "current_membership": current_membership,
        "hospital": (
            current_membership.get("hospital")
            if current_membership
            else None
        )
    }


def error_response(message, status_code):
    return jsonify({
        "success": False,
        "message": message
    }), status_code


def registration_response(result, account_type):
    # AuthService returns a dictionary, but this also supports
    # Supabase Auth response objects.
    if isinstance(result, dict):
        user_id = result.get("user_id")
        email = result.get("email")
    else:
        user = getattr(result, "user", None)
        user_id = getattr(user, "id", None)
        email = getattr(user, "email", None)

    response = {
        "success": True,
        "message": (
            "Registration successful. Check your email "
            "for confirmation instructions."
        ),
        "email_confirmation_required": True,
        "account_type": account_type
    }

    if account_type == "staff":
        response["approval_required"] = True
        response["message"] = (
            "Staff account created. Confirm your email. "
            "Hospital access requires administrator approval."
        )

    if user_id:
        response["user"] = {
            "id": user_id,
            "email": email
        }

    return jsonify(response), 201


# --------------------------------------------------
# PATIENT REGISTRATION
# --------------------------------------------------

@auth_bp.route("/register/patient", methods=["POST"])
def register_patient():
    data = request.get_json(silent=True) or {}

    try:
        result = AuthService.register_patient(
            email=data.get("email"),
            password=data.get("password"),
            full_name=data.get("full_name"),
            phone=data.get("phone"),
            date_of_birth=data.get("date_of_birth"),
            gender=data.get("gender"),
            preferred_language=data.get("preferred_language", "en"),
            needs_larger_text=data.get("needs_larger_text", False),
            terms_accepted=data.get("terms_accepted", False)
        )

        return registration_response(result, "patient")

    except ValueError as error:
        return error_response(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Patient registration failed"
        )

        return error_response(
            "Unable to create your patient account. "
            "Please check the registration details or try again.",
            400
        )


# --------------------------------------------------
# STAFF REGISTRATION
# --------------------------------------------------

@auth_bp.route("/register/staff", methods=["POST"])
def register_staff():
    data = request.get_json(silent=True) or {}

    try:
        result = AuthService.register_staff(
            email=data.get("email"),
            password=data.get("password"),
            full_name=data.get("full_name"),
            phone=data.get("phone"),
            hospital_id=data.get("hospital_id"),
            requested_role=data.get("requested_role"),
            professional_registration_number=data.get("professional_registration_number"),
            department=data.get("department")
        )

        return registration_response(result, "staff")

    except ValueError as error:
        return error_response(str(error), 400)

    except Exception as error:
        current_app.logger.exception(
            "Staff registration failed"
        )

        message = str(error).lower()

        if (
            "already registered" in message
            or "already exists" in message
        ):
            return error_response(
                "An account with this email address already exists.",
                409
            )

        return error_response(
            "Unable to create your staff account.",
            400
        )


# --------------------------------------------------
# LOGIN
# --------------------------------------------------

@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    try:
        result = AuthService.login(
            email=data.get("email"),
            password=data.get("password")
        )

        session = result.session
        user = result.user

        if not session or not user:
            return error_response(
                "Authentication failed.",
                401
            )

        user_data = build_user_response(user)

        return jsonify({
            "success": True,
            "message": "Login successful.",
            "access_token": session.access_token,
            "refresh_token": session.refresh_token,
            "token_type": "Bearer",
            "user": user_data,
            "memberships": user_data["memberships"],
            "current_membership": user_data["current_membership"]
        }), 200

    except ValueError as error:
        return error_response(str(error), 400)

    except Exception:
        current_app.logger.exception("Login failed")

        return error_response(
            "Invalid email or password.",
            401
        )


# --------------------------------------------------
# LOGOUT
# --------------------------------------------------

@auth_bp.route("/logout", methods=["POST"])
@authentication_required
def logout():
    try:
        access_token = getattr(g, "access_token", None)

        if not access_token:
            return error_response(
                "Authentication token is missing.",
                401
            )

        AuthService.logout()

        return jsonify({
            "success": True,
            "message": "Logout successful."
        }), 200

    except Exception:
        current_app.logger.exception("Logout failed")

        return error_response(
            "Unable to complete logout.",
            400
        )


# --------------------------------------------------
# CURRENT USER
# --------------------------------------------------

@auth_bp.route("/me", methods=["GET"])
@authentication_required
def current_user():
    try:
        user_id = get_current_user_id()

        if not user_id:
            return error_response(
                "Authenticated user could not be identified.",
                401
            )

        profile = get_user_profile(user_id)
        memberships = get_user_memberships(user_id)
        current_membership = get_primary_membership(memberships)
        platform_admin = is_platform_admin(user_id)

        user_data = {
            "id": user_id,
            "email": get_current_user_email(),
            **profile,
            "is_platform_admin": platform_admin
        }

        return jsonify({
            "success": True,
            "user": user_data,
            "memberships": memberships,
            "current_membership": current_membership,
            "hospital": (
                current_membership.get("hospital")
                if current_membership
                else None
            )
        }), 200

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve user profile"
        )

        return error_response(
            "Unable to retrieve your account information.",
            500
        )


# --------------------------------------------------
# HOSPITAL MEMBERSHIPS
# --------------------------------------------------

@auth_bp.route("/memberships", methods=["GET"])
@authentication_required
def user_memberships():
    try:
        user_id = get_current_user_id()

        if not user_id:
            return error_response(
                "Authenticated user could not be identified.",
                401
            )

        memberships = get_user_memberships(user_id)

        return jsonify({
            "success": True,
            "memberships": memberships,
            "current_membership": get_primary_membership(
                memberships
            )
        }), 200

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve memberships"
        )

        return error_response(
            "Unable to retrieve hospital memberships.",
            500
        )


# --------------------------------------------------
# PASSWORD RECOVERY
# --------------------------------------------------

@auth_bp.route("/forgot-password", methods=["POST"])
def forgot_password():
    data = request.get_json(silent=True) or {}

    try:
        AuthService.recover_password(
            data.get("email")
        )

        return jsonify({
            "success": True,
            "message": (
                "If an account exists for that email, "
                "password recovery instructions will be sent."
            )
        }), 200

    except ValueError as error:
        return error_response(str(error), 400)

    except Exception:
        current_app.logger.exception(
            "Password recovery failed"
        )

        return error_response(
            "Unable to process your password recovery request.",
            400
        )
