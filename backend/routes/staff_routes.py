
from datetime import datetime, timezone
from uuid import uuid4

from flask import Blueprint, current_app, g, jsonify, request

from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required


staff_bp = Blueprint("staff", __name__)

HOSPITAL_ADMIN_ROLE_ID = "b9e2661f-8cc9-47bf-ab7c-6ba708873b56"

VALID_REVIEW_STATUSES = {"approved", "rejected"}

VALID_APPLICATION_STATUSES = {
    "pending",
    "under_review",
    "approved",
    "rejected",
}


def _utc_now():
    return datetime.now(timezone.utc).isoformat()


def _error(message, status_code=400):
    return jsonify({
        "success": False,
        "message": message,
    }), status_code


def _success(
    data=None,
    message="Request completed successfully",
    status_code=200,
):
    payload = {
        "success": True,
        "message": message,
    }

    if data is not None:
        payload["data"] = data

    return jsonify(payload), status_code


def _get_hospital_admin_membership(hospital_id):
    """
    Verify that the authenticated user is an active
    hospital administrator for the requested hospital.
    """
    supabase = get_supabase_admin()

    result = (
        supabase.table("hospital_memberships")
        .select("id, hospital_id, user_id")
        .eq("hospital_id", hospital_id)
        .eq("user_id", g.current_user_id)
        .eq("role_id", HOSPITAL_ADMIN_ROLE_ID)
        .eq("membership_status", "active")
        .limit(1)
        .execute()
    )

    return result.data[0] if result.data else None


def _get_hospital_membership_ids(hospital_id):
    """
    Retrieve membership IDs belonging to a hospital.

    Staff applications are linked through membership_id,
    not through a hospital_id column.
    """
    supabase = get_supabase_admin()

    result = (
        supabase.table("hospital_memberships")
        .select("id")
        .eq("hospital_id", hospital_id)
        .execute()
    )

    return [
        membership["id"]
        for membership in (result.data or [])
    ]


@staff_bp.get("/applications")
@authentication_required
def list_staff_applications():
    """
    List staff applications belonging to a hospital
    managed by the authenticated hospital administrator.
    """
    hospital_id = request.args.get("hospital_id")
    status = request.args.get("status", "pending")

    if not hospital_id:
        return _error("hospital_id is required.", 422)

    if status not in VALID_APPLICATION_STATUSES | {"all"}:
        return _error(
            "Invalid application status filter.",
            422,
        )

    try:
        if not _get_hospital_admin_membership(hospital_id):
            return _error(
                "You are not an active administrator of this hospital.",
                403,
            )

        membership_ids = _get_hospital_membership_ids(
            hospital_id
        )

        if not membership_ids:
            return _success(
                [],
                "No staff applications found.",
            )

        supabase = get_supabase_admin()

        query = (
            supabase.table("staff_applications")
            .select(
                "id, membership_id, requested_department, "
                "professional_registration_number, professional_body, "
                "qualifications, application_status, reviewed_by, "
                "reviewed_at, review_notes, created_at"
            )
            .in_("membership_id", membership_ids)
        )

        if status != "all":
            query = query.eq("application_status", status)

        result = query.order(
            "created_at",
            desc=True,
        ).execute()

        return _success(
            result.data or [],
            "Staff applications retrieved successfully.",
        )

    except Exception:
        current_app.logger.exception(
            "Failed to retrieve staff applications."
        )

        return _error(
            "Unable to retrieve staff applications.",
            500,
        )


@staff_bp.patch("/applications/<string:membership_id>/review")
@authentication_required
def review_staff_application(membership_id):
    """
    Approve or reject a staff application.

    Only an active hospital administrator belonging
    to the same hospital can review the application.
    """
    data = request.get_json(silent=True) or {}

    hospital_id = data.get("hospital_id")
    decision = data.get("decision")
    review_notes = data.get("review_notes")

    if not hospital_id:
        return _error("hospital_id is required.", 422)

    if decision not in VALID_REVIEW_STATUSES:
        return _error(
            "decision must be either approved or rejected.",
            422,
        )

    if review_notes is not None:
        if not isinstance(review_notes, str):
            return _error(
                "review_notes must be text.",
                422,
            )

        review_notes = review_notes.strip()

        if len(review_notes) > 2000:
            return _error(
                "Review notes are too long.",
                422,
            )

    try:
        supabase = get_supabase_admin()

        # Verify administrator access to this hospital.
        if not _get_hospital_admin_membership(hospital_id):
            return _error(
                "You are not an active administrator of this hospital.",
                403,
            )

        # Retrieve and verify the membership.
        membership_result = (
            supabase.table("hospital_memberships")
            .select(
                "id, hospital_id, user_id, role_id, membership_status"
            )
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not membership_result.data:
            return _error(
                "Staff membership does not belong to this hospital.",
                404,
            )

        membership = membership_result.data[0]

        # Retrieve the application through membership_id.
        application_result = (
            supabase.table("staff_applications")
            .select("*")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        if not application_result.data:
            return _error(
                "Staff application not found.",
                404,
            )

        application = application_result.data[0]

        if application.get("application_status") in {
            "approved",
            "rejected",
        }:
            return _error(
                "This application has already been reviewed.",
                409,
            )

        if membership.get("membership_status") != "pending":
            return _error(
                "This staff membership is no longer pending.",
                409,
            )

        reviewed_at = _utc_now()

        # Create a staff profile before activating membership.
        if decision == "approved":
            existing_profile = (
                supabase.table("staff_profiles")
                .select("id")
                .eq("membership_id", membership_id)
                .limit(1)
                .execute()
            )

            if not existing_profile.data:
                staff_profile = {
                    "membership_id": membership_id,
                    "staff_number": (
                        "AS-" + uuid4().hex[:10].upper()
                    ),
                    "department": application.get(
                        "requested_department"
                    ),
                    "employment_status": "active",
                }

                supabase.table("staff_profiles").insert(
                    staff_profile
                ).execute()

        # Update the application status.
        application_update = {
            "application_status": decision,
            "reviewed_by": g.current_user_id,
            "reviewed_at": reviewed_at,
            "review_notes": review_notes,
        }

        supabase.table("staff_applications").update(
            application_update
        ).eq("membership_id", membership_id).execute()

        # Application status and membership status
        # use different allowed values.
        membership_status = (
            "active" if decision == "approved" else "rejected"
        )

        membership_update = {
            "membership_status": membership_status,
        }

        if decision == "approved":
            membership_update.update({
                "approved_by": g.current_user_id,
                "approved_at": reviewed_at,
                "joined_at": reviewed_at,
            })

        supabase.table("hospital_memberships").update(
            membership_update
        ).eq("id", membership_id).execute()

        return _success(
            {
                "membership_id": membership_id,
                "application_status": decision,
                "membership_status": membership_status,
            },
            (
                "Staff application approved successfully."
                if decision == "approved"
                else "Staff application rejected successfully."
            ),
        )

    except Exception:
        current_app.logger.exception(
            "Failed to review staff application."
        )

        return _error(
            "Unable to review staff application. "
            "Check backend logs.",
            500,
        )
