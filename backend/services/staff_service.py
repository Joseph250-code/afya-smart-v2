from datetime import datetime, timezone

from ..extensions import get_supabase_admin


class StaffService:

    @staticmethod
    def get_application(application_id):
        response = (
            get_supabase_admin()
            .table("staff_applications")
            .select(
                "*, hospital_memberships(*), "
                "hospital_memberships(profiles(*))"
            )
            .eq("id", application_id)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def get_membership_application(membership_id):
        response = (
            get_supabase_admin()
            .table("staff_applications")
            .select("*")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def list_hospital_applications(hospital_id, status=None):
        query = (
            get_supabase_admin()
            .table("staff_applications")
            .select(
                "*, hospital_memberships(*)"
            )
            .eq("hospital_memberships.hospital_id", hospital_id)
        )

        if status:
            query = query.eq("application_status", status)

        response = query.order("submitted_at").execute()

        return response.data or []

    @staticmethod
    def submit_application(
        membership_id,
        professional_registration_number=None,
        professional_body=None,
        requested_department=None,
        qualifications=None
    ):
        existing = StaffService.get_membership_application(
            membership_id
        )

        if existing:
            raise ValueError(
                "An application already exists for this membership"
            )

        data = {
            "membership_id": membership_id,
            "application_status": "pending"
        }

        optional_fields = {
            "professional_registration_number":
                professional_registration_number,
            "professional_body": professional_body,
            "requested_department": requested_department,
            "qualifications": qualifications
        }

        for field, value in optional_fields.items():
            if value:
                data[field] = value

        response = (
            get_supabase_admin()
            .table("staff_applications")
            .insert(data)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def review_application(
        application_id,
        reviewed_by,
        decision,
        review_notes=None
    ):
        if decision not in {"approved", "rejected"}:
            raise ValueError("Invalid application decision")

        application = StaffService.get_application(application_id)

        if not application:
            raise ValueError("Staff application not found")

        if application["application_status"] not in {
            "pending",
            "under_review"
        }:
            raise ValueError("This application has already been reviewed")

        data = {
            "application_status": decision,
            "reviewed_by": reviewed_by,
            "reviewed_at": datetime.now(timezone.utc).isoformat(),
            "review_notes": review_notes
        }

        response = (
            get_supabase_admin()
            .table("staff_applications")
            .update(data)
            .eq("id", application_id)
            .execute()
        )

        if not response.data:
            return None

        application = response.data[0]

        membership_status = (
            "active" if decision == "approved" else "rejected"
        )

        (
            get_supabase_admin()
            .table("hospital_memberships")
            .update({
                "membership_status": membership_status,
                "approved_by": reviewed_by,
                "approved_at": datetime.now(
                    timezone.utc
                ).isoformat() if decision == "approved" else None
            })
            .eq("id", application["membership_id"])
            .execute()
        )

        return application

    @staticmethod
    def create_staff_profile(
        membership_id,
        staff_number,
        department=None,
        job_title=None,
        employment_start_date=None
    ):
        existing = (
            get_supabase_admin()
            .table("staff_profiles")
            .select("id")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        if existing.data:
            raise ValueError(
                "A staff profile already exists for this membership"
            )

        data = {
            "membership_id": membership_id,
            "staff_number": staff_number,
            "employment_status": "active"
        }

        optional_fields = {
            "department": department,
            "job_title": job_title,
            "employment_start_date": employment_start_date
        }

        for field, value in optional_fields.items():
            if value:
                data[field] = value

        response = (
            get_supabase_admin()
            .table("staff_profiles")
            .insert(data)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def get_staff_member(membership_id):
        response = (
            get_supabase_admin()
            .table("staff_profiles")
            .select("*")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None
