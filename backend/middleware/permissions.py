
from functools import wraps

from flask import jsonify, g, current_app

from ..extensions import get_supabase_admin


# Patient-facing permissions.
# These grant read access only, never staff management privileges.
PATIENT_READ_PERMISSIONS = {
    "medical_records.view",
    "medical-records.view",
    "records.view",
    "medical_records.read",
    "records.read",

    "prescriptions.view",
    "prescription.view",
    "prescriptions.read",

    "payments.view",
    "billing.view",
    "invoices.view",
    "payments.read",
    "billing.read",
    "invoices.read",
}


def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def _is_patient_permission(permission_code):
    return permission_code in PATIENT_READ_PERMISSIONS


def _verify_patient_access(
    permission_code,
    user_id,
    hospital_id
):
    """
    Verify patient-level access without assigning a staff role.

    The patient must have an active patient record belonging
    to the selected hospital.
    """

    patient = getattr(g, "current_patient", None)

    if not isinstance(patient, dict):
        return _error(
            "Active patient registration is required.",
            403
        )

    if str(patient.get("profile_id")) != str(user_id):
        return _error(
            "Patient account verification failed.",
            403
        )

    if str(patient.get("hospital_id")) != str(hospital_id):
        return _error(
            "You do not have access to this hospital.",
            403
        )

    if patient.get("patient_status") != "active":
        return _error(
            "Your patient registration is not active.",
            403
        )

    if not _is_patient_permission(permission_code):
        return _error(
            "This action requires staff permissions.",
            403
        )

    # Record patient-specific context for downstream routes
    # and services. They must use this patient ID to restrict
    # records, invoices and prescriptions to this patient.
    g.current_patient_id = patient.get("id")
    g.current_role_ids = []
    g.current_permissions = {
        permission_code
    }
    g.current_access_type = "patient"

    return None


def permission_required(permission_code):

    if (
        not isinstance(permission_code, str)
        or not permission_code.strip()
    ):
        raise ValueError(
            "A valid permission code is required."
        )

    permission_code = permission_code.strip()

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

            # -------------------------------------------------
            # PATIENT ACCESS
            # -------------------------------------------------
            # Patients do not have staff role IDs. Their access
            # is verified using their active hospital patient
            # registration instead.
            if access_type == "patient":

                patient_error = _verify_patient_access(
                    permission_code,
                    user_id,
                    hospital_id
                )

                if patient_error:
                    return patient_error

                return function(*args, **kwargs)

            # -------------------------------------------------
            # STAFF ACCESS
            # -------------------------------------------------
            # Existing hospital staff authorization remains
            # unchanged.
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
                    and str(membership.get("user_id")) == str(user_id)
                    and str(membership.get("hospital_id")) == str(hospital_id)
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
                    membership["role_id"]
                    for membership in active_memberships
                })

                override_response = (
                    database
                    .table("hospital_role_permission_overrides")
                    .select("role_id")
                    .eq("hospital_id", hospital_id)
                    .in_("role_id", role_ids)
                    .execute()
                )

                overridden_role_ids = {
                    row["role_id"]
                    for row in (override_response.data or [])
                    if row.get("role_id")
                }

                permission_ids = set()

                if overridden_role_ids:

                    local_assignments = (
                        database
                        .table("hospital_role_permissions")
                        .select("permission_id")
                        .eq("hospital_id", hospital_id)
                        .in_(
                            "role_id",
                            list(overridden_role_ids)
                        )
                        .execute()
                        .data or []
                    )

                    permission_ids.update(
                        row["permission_id"]
                        for row in local_assignments
                        if row.get("permission_id")
                    )

                global_role_ids = [
                    role_id
                    for role_id in role_ids
                    if role_id not in overridden_role_ids
                ]

                if global_role_ids:

                    global_assignments = (
                        database
                        .table("role_permissions")
                        .select("permission_id")
                        .in_(
                            "role_id",
                            global_role_ids
                        )
                        .execute()
                        .data or []
                    )

                    permission_ids.update(
                        row["permission_id"]
                        for row in global_assignments
                        if row.get("permission_id")
                    )

                permission_ids = list(permission_ids)

                if not permission_ids:
                    return _error(
                        "You do not have permission to perform this action.",
                        403
                    )

                permissions_response = (
                    database
                    .table("permissions")
                    .select("id,code")
                    .in_("id", permission_ids)
                    .execute()
                )

                available_permissions = {
                    permission["code"]
                    for permission in (
                        permissions_response.data or []
                    )
                    if (
                        isinstance(permission, dict)
                        and permission.get("code")
                    )
                }

                # Preserve the hospital administrator billing
                # visibility exception.
                if permission_code == "payments.view":

                    role_rows = (
                        database
                        .table("roles")
                        .select("code")
                        .in_("id", role_ids)
                        .execute()
                        .data or []
                    )

                    if any(
                        str(
                            row.get("code", "")
                        ).strip().lower() == "hospital_admin"
                        for row in role_rows
                    ):
                        available_permissions.add(
                            "payments.view"
                        )

                if permission_code not in available_permissions:
                    return _error(
                        "You do not have permission to perform this action.",
                        403
                    )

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
