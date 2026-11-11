
from functools import wraps

from flask import jsonify, g, current_app

from ..extensions import get_supabase_admin


# =========================================================
# PATIENT PERMISSIONS
# =========================================================

PATIENT_ALLOWED_PERMISSIONS = {
    "medical_records.view",
    "prescriptions.view",
    "payments.view",
    "payments.initiate",
    "laboratory.view",
}


# =========================================================
# ROLE-SPECIFIC PERMISSION EXCEPTIONS
# =========================================================

# Recognised database role codes for doctors.
# These aliases only grant the same limited doctor access.

DOCTOR_ROLE_CODES = {
    "doctor",
    "medical_doctor",
    "medical_officer",
    "physician",
    "medical_practitioner",
}

# Doctors can:
# - View laboratory requests and results.
# - Create laboratory test requests.
#
# Doctors cannot:
# - Record laboratory results.
# - Review laboratory results.
# - Manage laboratory request statuses.

DOCTOR_PERMISSION_EXCEPTIONS = {
    "laboratory.view",
    "laboratory.create",
}


LAB_TECHNICIAN_ROLE_CODES = {
    "lab_technician",
    "laboratory_technician",
    "lab_tech",
}

LAB_TECHNICIAN_PERMISSION_EXCEPTIONS = {
    "laboratory.view",
    "laboratory.create",
    "laboratory.manage",
}


HOSPITAL_ADMIN_ROLE_CODES = {
    "hospital_admin",
    "hospital_administrator",
}

HOSPITAL_ADMIN_PERMISSION_EXCEPTIONS = {
    "laboratory.view",
    "laboratory.create",
    "laboratory.manage",
}


ROLE_PERMISSION_EXCEPTIONS = {
    "doctor": DOCTOR_PERMISSION_EXCEPTIONS,
    "medical_doctor": DOCTOR_PERMISSION_EXCEPTIONS,
    "medical_officer": DOCTOR_PERMISSION_EXCEPTIONS,
    "physician": DOCTOR_PERMISSION_EXCEPTIONS,
    "medical_practitioner": DOCTOR_PERMISSION_EXCEPTIONS,

    "lab_technician": LAB_TECHNICIAN_PERMISSION_EXCEPTIONS,
    "laboratory_technician": LAB_TECHNICIAN_PERMISSION_EXCEPTIONS,
    "lab_tech": LAB_TECHNICIAN_PERMISSION_EXCEPTIONS,

    "hospital_admin": HOSPITAL_ADMIN_PERMISSION_EXCEPTIONS,
    "hospital_administrator": HOSPITAL_ADMIN_PERMISSION_EXCEPTIONS,
}


# =========================================================
# COMMON HELPERS
# =========================================================

def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def _normalise_id(value):
    if value is None:
        return None

    return str(value).strip()


def _normalise_role_code(value):
    if not value:
        return None

    return str(value).strip().lower().replace(" ", "_").replace("-", "_")


def _get_role_codes(database, role_ids, memberships=None):
    """
    Resolve role codes from the roles table.

    Also checks role information already included in
    authenticated membership objects.

    Database role IDs remain the primary source.
    Membership metadata provides additional compatibility
    with authentication middleware that includes role details.
    """

    role_codes = set()

    if memberships:
        for membership in memberships:
            if not isinstance(membership, dict):
                continue

            direct_code = (
                membership.get("role_code")
                or membership.get("code")
            )

            if direct_code:
                normalized = _normalise_role_code(direct_code)

                if normalized:
                    role_codes.add(normalized)

            role_data = membership.get("role")

            if isinstance(role_data, dict):
                nested_code = (
                    role_data.get("code")
                    or role_data.get("role_code")
                )

                if nested_code:
                    normalized = _normalise_role_code(
                        nested_code
                    )

                    if normalized:
                        role_codes.add(normalized)

    if not role_ids:
        return role_codes

    response = (
        database
        .table("roles")
        .select("id,code")
        .in_("id", role_ids)
        .execute()
    )

    for row in response.data or []:
        if not isinstance(row, dict):
            continue

        code = _normalise_role_code(
            row.get("code")
        )

        if code:
            role_codes.add(code)

    return role_codes


# =========================================================
# STAFF PERMISSION RESOLUTION
# =========================================================

def _get_staff_permissions(
    database,
    hospital_id,
    role_ids,
    memberships=None
):
    """
    Resolve permissions for all active staff roles.

    Resolution rules:

    1. Roles without a hospital override use global
       role_permissions.

    2. Roles with a hospital override use their
       hospital_role_permissions assignments.

    3. Permissions from multiple active memberships
       are combined.

    4. Role-specific exceptions preserve the required
       laboratory permissions.

    5. Doctors cannot use laboratory result-management
       permissions through their role exceptions.
    """

    if not role_ids:
        return set()

    role_ids = list({
        _normalise_id(role_id)
        for role_id in role_ids
        if _normalise_id(role_id)
    })

    if not role_ids:
        return set()

    role_codes = _get_role_codes(
        database,
        role_ids,
        memberships
    )

    # ---------------------------------------------
    # FIND HOSPITAL-SPECIFIC OVERRIDES
    # ---------------------------------------------

    override_response = (
        database
        .table("hospital_role_permission_overrides")
        .select("role_id")
        .eq("hospital_id", hospital_id)
        .in_("role_id", role_ids)
        .execute()
    )

    overridden_role_ids = {
        _normalise_id(row.get("role_id"))
        for row in (override_response.data or [])
        if isinstance(row, dict) and row.get("role_id")
    }

    permission_ids = set()

    # ---------------------------------------------
    # HOSPITAL-SPECIFIC PERMISSIONS
    # ---------------------------------------------

    if overridden_role_ids:
        local_response = (
            database
            .table("hospital_role_permissions")
            .select("permission_id")
            .eq("hospital_id", hospital_id)
            .in_(
                "role_id",
                list(overridden_role_ids)
            )
            .execute()
        )

        permission_ids.update(
            _normalise_id(row.get("permission_id"))
            for row in (local_response.data or [])
            if isinstance(row, dict) and row.get("permission_id")
        )

    # ---------------------------------------------
    # GLOBAL PERMISSIONS FOR NON-OVERRIDDEN ROLES
    # ---------------------------------------------

    global_role_ids = [
        role_id
        for role_id in role_ids
        if role_id not in overridden_role_ids
    ]

    if global_role_ids:
        global_response = (
            database
            .table("role_permissions")
            .select("permission_id")
            .in_("role_id", global_role_ids)
            .execute()
        )

        permission_ids.update(
            _normalise_id(row.get("permission_id"))
            for row in (global_response.data or [])
            if isinstance(row, dict) and row.get("permission_id")
        )

    permission_ids.discard(None)

    available_permissions = set()

    # ---------------------------------------------
    # RESOLVE PERMISSION CODES
    # ---------------------------------------------

    if permission_ids:
        permissions_response = (
            database
            .table("permissions")
            .select("id,code")
            .in_("id", list(permission_ids))
            .execute()
        )

        available_permissions = {
            str(row.get("code")).strip().lower()
            for row in (permissions_response.data or [])
            if (
                isinstance(row, dict)
                and row.get("code")
            )
        }

    # ---------------------------------------------
    # APPLY ROLE-SPECIFIC EXCEPTIONS
    # ---------------------------------------------

    for role_code in role_codes:
        normalized_role_code = _normalise_role_code(
            role_code
        )

        role_exceptions = ROLE_PERMISSION_EXCEPTIONS.get(
            normalized_role_code,
            set()
        )

        available_permissions.update(
            role_exceptions
        )

    return available_permissions


# =========================================================
# PATIENT ACCESS VERIFICATION
# =========================================================

def _verify_patient_access(
    permission_code,
    user_id,
    hospital_id
):
    patient = getattr(
        g,
        "current_patient",
        None
    )

    if not isinstance(patient, dict):
        return _error(
            "Active patient registration is required.",
            403
        )

    if (
        _normalise_id(patient.get("profile_id"))
        != _normalise_id(user_id)
    ):
        return _error(
            "Patient account verification failed.",
            403
        )

    if (
        _normalise_id(patient.get("hospital_id"))
        != _normalise_id(hospital_id)
    ):
        return _error(
            "You do not have access to this hospital.",
            403
        )

    if patient.get("patient_status") != "active":
        return _error(
            "Your patient registration is not active.",
            403
        )

    patient_id = patient.get("id")

    if not patient_id:
        return _error(
            "Patient registration could not be verified.",
            403
        )

    if permission_code not in PATIENT_ALLOWED_PERMISSIONS:
        return _error(
            "This action requires staff permissions.",
            403
        )

    g.current_patient_id = patient_id
    g.current_role_ids = []
    g.current_permissions = set(
        PATIENT_ALLOWED_PERMISSIONS
    )
    g.current_access_type = "patient"

    g.current_memberships = []
    g.current_membership = None

    return None


# =========================================================
# PERMISSION DECORATOR
# =========================================================

def permission_required(permission_code):

    if (
        not isinstance(permission_code, str)
        or not permission_code.strip()
    ):
        raise ValueError(
            "A valid permission code is required."
        )

    permission_code = permission_code.strip().lower()

    def decorator(function):

        @wraps(function)
        def decorated(*args, **kwargs):

            user_id = getattr(
                g,
                "current_user_id",
                None
            )

            hospital_id = getattr(
                g,
                "current_hospital_id",
                None
            )

            if not user_id:
                return _error(
                    "Authentication required.",
                    401
                )

            if not hospital_id:
                return _error(
                    "Hospital context is required.",
                    400
                )

            access_type = getattr(
                g,
                "current_access_type",
                None
            )

            # -------------------------------------
            # PATIENT ACCESS
            # -------------------------------------

            if access_type == "patient":

                patient_error = _verify_patient_access(
                    permission_code,
                    user_id,
                    hospital_id
                )

                if patient_error:
                    return patient_error

                return function(*args, **kwargs)

            # -------------------------------------
            # STAFF ACCESS
            # -------------------------------------

            memberships = getattr(
                g,
                "current_memberships",
                []
            )

            if not isinstance(memberships, list):
                return _error(
                    "Invalid hospital membership context.",
                    403
                )

            active_memberships = [
                membership
                for membership in memberships
                if (
                    isinstance(membership, dict)
                    and _normalise_id(
                        membership.get("user_id")
                    ) == _normalise_id(user_id)
                    and _normalise_id(
                        membership.get("hospital_id")
                    ) == _normalise_id(hospital_id)
                    and membership.get("membership_status") == "active"
                    and membership.get("role_id")
                )
            ]

            if not active_memberships:
                return _error(
                    "No active membership for this hospital.",
                    403
                )

            try:
                database = get_supabase_admin()

                if database is None:
                    current_app.logger.error(
                        "Supabase permission client unavailable."
                    )

                    return _error(
                        "Permission service is unavailable.",
                        503
                    )

                role_ids = list({
                    _normalise_id(
                        membership.get("role_id")
                    )
                    for membership in active_memberships
                    if membership.get("role_id")
                })

                # ---------------------------------
                # RESOLVE ALL STAFF PERMISSIONS
                # ---------------------------------

                role_codes = _get_role_codes(
                    database,
                    role_ids,
                    active_memberships
                )

                available_permissions = _get_staff_permissions(
                    database=database,
                    hospital_id=hospital_id,
                    role_ids=role_ids,
                    memberships=active_memberships
                )

                # ---------------------------------
                # PRESERVE BILLING VISIBILITY RULE
                # ---------------------------------

                if permission_code == "payments.view":
                    if role_codes.intersection(
                        HOSPITAL_ADMIN_ROLE_CODES
                    ):
                        available_permissions.add(
                            "payments.view"
                        )

                # ---------------------------------
                # FINAL PERMISSION CHECK
                # ---------------------------------

                if permission_code not in available_permissions:
                    current_app.logger.warning(
                        "Permission denied: user=%s hospital=%s "
                        "permission=%s role_ids=%s role_codes=%s "
                        "available=%s",
                        user_id,
                        hospital_id,
                        permission_code,
                        role_ids,
                        sorted(role_codes),
                        sorted(available_permissions)
                    )

                    return _error(
                        "You do not have permission to perform this action.",
                        403
                    )

                # ---------------------------------
                # SET VERIFIED REQUEST CONTEXT
                # ---------------------------------

                g.current_role_ids = role_ids
                g.current_permissions = available_permissions
                g.current_access_type = "staff"

            except Exception:
                current_app.logger.exception(
                    "Permission verification failed."
                )

                return _error(
                    "Unable to verify permissions.",
                    500
                )

            return function(*args, **kwargs)

        return decorated

    return decorator
