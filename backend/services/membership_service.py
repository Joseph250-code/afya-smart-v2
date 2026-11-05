from .. import extensions


class MembershipService:

    @staticmethod
    def get_user_memberships(user_id):
        client = extensions.get_supabase_admin()

        response = (
            client
            .table("hospital_memberships")
            .select("*")
            .eq("user_id", user_id)
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_active_memberships(user_id, hospital_id):
        client = extensions.get_supabase_admin()

        response = (
            client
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
        client = extensions.get_supabase_admin()

        response = (
            client
            .table("hospital_memberships")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "pending")
            .execute()
        )

        return response.data or []
