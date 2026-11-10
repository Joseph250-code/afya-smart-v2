
from functools import wraps

from flask import jsonify, g, current_app, request

from ..extensions import get_supabase_admin


def _error(message, status):
    return jsonify({
        "success": False,
        "message": message
    }), status


def _get_requested_hospital_id(kwargs):
    hospital_id = kwargs.get("hospital_id")

    if hospital_id:
        return str(hospital_id)

    hospital_id = request.args.get("hospital_id")

    if hospital_id:
        return str(hospital_id)

    data = request.get_json(silent=True)

    if isinstance(data, dict):
        hospital_id = data.get("hospital_id")

        if hospital_id:
            return str(hospital_id)

    hospital_id = request.headers.get("X-Hospital-ID")

    if hospital_id:
        return str(hospital_id)

    return None


def _get_active_staff_memberships(database, user_id):
    response = (
        database
        .table("hospital_memberships")
        .select(
            "id,user_id,hospital_id,role_id,"
            "membership_status,is_primary"
        )
        .eq("user_id", user_id)
        .eq("membership_status", "active")
        .execute()
    )

    return response.data or []


def _get_active_patient_records(database, user_id, hospital_id=None):
    query = (
        database
        .table("patients")
        .select(
            "id,hospital_id,profile_id,"
            "patient_number,patient_status"
        )
        .eq("profile_id", user_id)
        .eq("patient_status", "active")
    )

    if hospital_id:
        query = query.eq("hospital_id", hospital_id)

    response = query.execute()

    return response.data or []


def _resolve_hospital_id(
    requested_hospital_id,
    staff_memberships,
    patient_records
):
    if requested_hospital_id:
        return str(requested_hospital_id)

    available_hospital_ids = {
        str(item["hospital_id"])
        for item in staff_memberships + patient_records
        if item.get("hospital_id")
    }

    if len(available_hospital_ids) == 1:
        return next(iter(available_hospital_ids))

    primary_memberships = [
        membership
        for membership in staff_memberships
        if membership.get("is_primary") is True
    ]

    if len(primary_memberships) == 1:
        return str(primary_memberships[0]["hospital_id"])

    if len(available_hospital_ids) > 1:
        return None

    return None


def hospital_access_required(function):
    @wraps(function)
    def decorated(*args, **kwargs):

        user_id = getattr(g, "current_user_id", None)

        if not user_id:
            return _error("Authentication required.", 401)

        try:
            database = get_supabase_admin()

            if database is None:
                return _error(
                    "Hospital access service is unavailable.",
                    503
                )

            # Staff access continues to use hospital_memberships.
            staff_memberships = _get_active_staff_memberships(
                database,
                user_id
            )

            # Patient access is established by an active,
            # hospital-specific patient record.
            patient_records = _get_active_patient_records(
                database,
                user_id
            )

            if not staff_memberships and not patient_records:
                return _error(
                    "You do not have an active hospital membership.",
                    403
                )

            requested_hospital_id = _get_requested_hospital_id(
                kwargs
            )

            hospital_id = _resolve_hospital_id(
                requested_hospital_id,
                staff_memberships,
                patient_records
            )

            if not hospital_id:
                return _error(
                    "Select a hospital before continuing.",
                    400
                )

            selected_staff_memberships = [
                membership
                for membership in staff_memberships
                if str(membership.get("hospital_id")) == hospital_id
            ]

            selected_patient_records = [
                patient
                for patient in patient_records
                if str(patient.get("hospital_id")) == hospital_id
            ]

            # The selected hospital must have either an active
            # staff membership or an active patient record.
            if (
                not selected_staff_memberships
                and not selected_patient_records
            ):
                return _error(
                    "You do not have active access to this hospital.",
                    403
                )

            hospital_response = (
                database
                .table("hospitals")
                .select("id,name,status")
                .eq("id", hospital_id)
                .limit(1)
                .execute()
            )

            hospitals = hospital_response.data or []

            if not hospitals:
                return _error("Hospital not found.", 404)

            hospital = hospitals[0]

            if hospital.get("status") != "active":
                return _error(
                    "This hospital is not currently active.",
                    403
                )

            # Preserve the existing staff membership context.
            # Patient records do not receive staff roles or permissions.
            g.current_hospital_id = hospital_id
            g.current_hospital = hospital
            g.current_patient = (
                selected_patient_records[0]
                if selected_patient_records
                else None
            )

            if selected_staff_memberships:
                g.current_memberships = selected_staff_memberships
                g.current_membership = selected_staff_memberships[0]
                g.current_access_type = "staff"

            else:
                # Patient-level access only. No staff role_id,
                # staff permissions, or fabricated membership row.
                patient_access = {
                    "id": None,
                    "user_id": user_id,
                    "hospital_id": hospital_id,
                    "role_id": None,
                    "membership_status": "active",
                    "membership_type": "patient",
                    "is_primary": False,
                    "patient_id": selected_patient_records[0]["id"]
                }

                g.current_memberships = [patient_access]
                g.current_membership = patient_access
                g.current_access_type = "patient"

            return function(*args, **kwargs)

        except Exception:
            current_app.logger.exception(
                "Hospital access verification failed."
            )

            return _error(
                "Unable to verify hospital access.",
                500
            )

    return decorated
