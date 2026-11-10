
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
    Return active doctors registered at a hospital.

    Access is allowed to:
    - Active hospital staff members.
    - Patients with an active patient record at that hospital.

    The response includes membership_id because appointments must
    reference the doctor's hospital membership, not just their profile.
    """

    hospital_id = request.args.get("hospital_id", type=str)

    if not hospital_id:
        return _error("hospital_id is required.", 422)

    try:
        supabase = get_supabase_admin()

        if supabase is None:
            current_app.logger.error(
                "Supabase admin client is unavailable."
            )
            return _error(
                "Hospital directory is temporarily unavailable.",
                503,
            )

        # Confirm that the requester belongs to this hospital either
        # as an active staff member or as a registered patient.
        staff_membership = (
            supabase.table("hospital_memberships")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("user_id", g.current_user_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        has_staff_access = bool(staff_membership.data)

        has_patient_access = False

        if not has_staff_access:
            patient_response = (
                supabase.table("patients")
                .select("id")
                .eq("hospital_id", hospital_id)
                .eq("profile_id", g.current_user_id)
                .eq("patient_status", "active")
                .limit(1)
                .execute()
            )

            has_patient_access = bool(patient_response.data)

        if not has_staff_access and not has_patient_access:
            return _error(
                "You do not have an active patient registration "
                "or staff membership at this hospital.",
                403,
            )

        # Find the configured doctor role.
        doctor_role_response = (
            supabase.table("roles")
            .select("id")
            .eq("code", "doctor")
            .limit(1)
            .execute()
        )

        if not doctor_role_response.data:
            current_app.logger.error(
                "Doctor role configuration was not found."
            )

            return _error(
                "Doctor role configuration was not found.",
                500,
            )

        doctor_role_id = doctor_role_response.data[0]["id"]

        # Retrieve active doctor memberships belonging to this hospital.
        memberships_response = (
            supabase.table("hospital_memberships")
            .select("id, user_id")
            .eq("hospital_id", hospital_id)
            .eq("role_id", doctor_role_id)
            .eq("membership_status", "active")
            .execute()
        )

        doctor_memberships = memberships_response.data or []

        if not doctor_memberships:
            return _success(
                [],
                "No active doctors found for this hospital.",
            )

        user_ids = list({
            membership["user_id"]
            for membership in doctor_memberships
            if membership.get("user_id")
        })

        if not user_ids:
            return _success(
                [],
                "No active doctors found for this hospital.",
            )

        # Retrieve the corresponding profile details.
        profiles_response = (
            supabase.table("profiles")
            .select("id, full_name")
            .in_("id", user_ids)
            .execute()
        )

        profile_map = {
            profile["id"]: profile
            for profile in (profiles_response.data or [])
        }

        doctors = []

        for membership in doctor_memberships:
            user_id = membership.get("user_id")
            profile = profile_map.get(user_id)

            if not profile:
                continue

            doctors.append({
                "membership_id": membership["id"],
                "user_id": user_id,
                "full_name": (
                    profile.get("full_name") or "Doctor"
                ),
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
