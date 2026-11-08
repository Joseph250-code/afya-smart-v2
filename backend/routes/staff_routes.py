
from flask import Blueprint, request, g, current_app

from ..middleware.authentication import authentication_required
from ..extensions import get_supabase_admin


staff_bp = Blueprint("staff", __name__)


def _success(data, message="Success", status_code=200):
    return {
        "success": True,
        "message": message,
        "data": data,
    }, status_code


def _error(message, status_code=400):
    return {
        "success": False,
        "message": message,
        "data": None,
    }, status_code


@staff_bp.get("/doctors")
@authentication_required
def list_hospital_doctors():
    """
    Return active doctors for a hospital.

    Access is allowed to:
    - Active hospital staff members.
    - Patients with an active patient record at that hospital.
    """

    hospital_id = request.args.get("hospital_id")

    if not hospital_id:
        return _error("hospital_id is required.", 422)

    try:
        supabase = get_supabase_admin()

        # Check whether the authenticated user is active hospital staff.
        staff_membership = (
            supabase.table("hospital_memberships")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("user_id", g.current_user_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        # If the user is not staff, check their patient registration.
        patient_record = None

        if not staff_membership.data:
            patient_response = (
                supabase.table("patients")
                .select("id")
                .eq("hospital_id", hospital_id)
                .eq("profile_id", g.current_user_id)
                .eq("patient_status", "active")
                .limit(1)
                .execute()
            )

            patient_record = (
                patient_response.data[0]
                if patient_response.data
                else None
            )

        if not staff_membership.data and not patient_record:
            return _error(
                "You do not have an active patient registration "
                "or staff membership at this hospital.",
                403,
            )

        # Retrieve the doctor role.
        doctor_role = (
            supabase.table("roles")
            .select("id")
            .eq("code", "doctor")
            .limit(1)
            .execute()
        )

        if not doctor_role.data:
            current_app.logger.error(
                "Doctor role configuration was not found."
            )

            return _error(
                "Doctor role configuration was not found.",
                500,
            )

        doctor_role_id = doctor_role.data[0]["id"]

        # Retrieve active doctor memberships for this hospital.
        memberships = (
            supabase.table("hospital_memberships")
            .select("id, user_id")
            .eq("hospital_id", hospital_id)
            .eq("role_id", doctor_role_id)
            .eq("membership_status", "active")
            .execute()
        )

        doctor_memberships = memberships.data or []

        if not doctor_memberships:
            return _success(
                [],
                "No active doctors found for this hospital.",
            )

        user_ids = list({
            membership["user_id"]
            for membership in doctor_memberships
        })

        # Retrieve doctor profile details.
        profiles = (
            supabase.table("profiles")
            .select("id, full_name")
            .in_("id", user_ids)
            .execute()
        )

        profile_map = {
            profile["id"]: profile
            for profile in (profiles.data or [])
        }

        doctors = []

        for membership in doctor_memberships:
            profile = profile_map.get(membership["user_id"])

            if not profile:
                continue

            doctors.append({
                "membership_id": membership["id"],
                "user_id": membership["user_id"],
                "full_name": profile.get("full_name") or "Doctor",
            })

        doctors.sort(
            key=lambda doctor: doctor["full_name"].lower()
        )

        return _success(
            doctors,
            "Active hospital doctors retrieved successfully.",
        )

    except Exception:
        current_app.logger.exception(
            "Failed to retrieve hospital doctors."
        )

        return _error(
            "Unable to retrieve hospital doctors.",
            500,
        )
