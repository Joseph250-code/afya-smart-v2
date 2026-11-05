
from extensions import supabase_admin


class MembershipService:

    @staticmethod
    def get_user_memberships(user_id):
        response = (
            supabase_admin
            .table("hospital_memberships")
            .select("*")
            .eq("user_id", user_id)
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_active_membership(user_id, hospital_id):
        response = (
            supabase_admin
            .table("hospital_memberships")
            .select("*")
            .eq("user_id", user_id)
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .maybe_single()
            .execute()
        )

        return response.data

    @staticmethod
    def get_pending_memberships(hospital_id):
        response = (
            supabase_admin
            .table("hospital_memberships")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "pending")
            .execute()
        )

        return response.data or []

