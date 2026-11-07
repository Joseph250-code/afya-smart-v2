from datetime import datetime, timezone

from ..extensions import get_supabase_admin


class MembershipService:

    @staticmethod
    def get_user_memberships(user_id):
        response = (
            get_supabase_admin()
            .table("hospital_memberships")
            .select("*")
            .eq("user_id", user_id)
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_active_memberships(user_id, hospital_id):
        response = (
            get_supabase_admin()
            .table("hospital_memberships")
            .select("*")
            .eq("user_id", user_id)
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_active_membership(user_id, hospital_id):
        memberships = MembershipService.get_active_memberships(
            user_id,
            hospital_id
        )

        return memberships[0] if memberships else None

    @staticmethod
    def get_pending_memberships(hospital_id):
        response = (
            get_supabase_admin()
            .table("hospital_memberships")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "pending")
            .execute()
        )

        return response.data or []

    @staticmethod
    def create_membership(
        hospital_id,
        user_id,
        role_id,
        membership_status="pending"
    ):
        response = (
            get_supabase_admin()
            .table("hospital_memberships")
            .insert({
                "hospital_id": hospital_id,
                "user_id": user_id,
                "role_id": role_id,
                "membership_status": membership_status
            })
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def update_membership_status(
        membership_id,
        membership_status,
        approved_by=None
    ):
        data = {
            "membership_status": membership_status
        }

        if membership_status == "active":
            if not approved_by:
                raise ValueError(
                    "Approver is required to activate a membership"
                )

            data["approved_by"] = approved_by
            data["approved_at"] = datetime.now(
                timezone.utc
            ).isoformat()

        response = (
            get_supabase_admin()
            .table("hospital_memberships")
            .update(data)
            .eq("id", membership_id)
            .execute()
        )

        return response.data[0] if response.data else None
