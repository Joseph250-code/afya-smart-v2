
import os
import requests

from ..extensions import get_supabase_admin


class PlatformService:

    @staticmethod
    def _database():
        database = get_supabase_admin()

        if database is None:
            raise RuntimeError(
                "Platform database connection is unavailable."
            )

        return database

    @staticmethod
    def _call_user_rpc(function_name, payload, access_token):
        if not access_token:
            raise ValueError("An authenticated access token is required.")

        supabase_url = os.getenv("SUPABASE_URL")
        anon_key = os.getenv("SUPABASE_ANON_KEY")

        if not supabase_url or not anon_key:
            raise RuntimeError(
                "Supabase public configuration is missing."
            )

        url = (
            supabase_url.rstrip("/")
            + "/rest/v1/rpc/"
            + function_name
        )

        response = requests.post(
            url,
            json=payload,
            headers={
                "apikey": anon_key,
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json"
            },
            timeout=20
        )

        if response.status_code >= 400:
            try:
                message = response.json().get("message")
            except ValueError:
                message = None

            raise ValueError(
                message or "The platform administrator operation failed."
            )

        return response.json()

    @staticmethod
    def list_hospitals(status=None):
        database = PlatformService._database()

        query = (
            database.table("hospitals")
            .select("*")
            .order("created_at", desc=True)
        )

        if status:
            query = query.eq("status", status)

        result = query.execute()
        return result.data or []

    @staticmethod
    def update_hospital_status(
        hospital_id,
        status,
        actor_id
    ):
        allowed_statuses = {
            "pending",
            "active",
            "suspended",
            "rejected"
        }

        if status not in allowed_statuses:
            raise ValueError("Invalid hospital status.")

        database = PlatformService._database()

        existing = (
            database.table("hospitals")
            .select("id,status")
            .eq("id", hospital_id)
            .maybe_single()
            .execute()
        )

        if not existing.data:
            raise ValueError("Hospital not found.")

        result = (
            database.table("hospitals")
            .update({"status": status})
            .eq("id", hospital_id)
            .execute()
        )

        updated = (result.data or [None])[0]

        database.table("audit_logs").insert({
            "actor_id": actor_id,
            "action": "hospital.status_updated",
            "entity_type": "hospital",
            "entity_id": hospital_id,
            "metadata": {
                "previous_status": existing.data.get("status"),
                "new_status": status
            }
        }).execute()

        return updated

    @staticmethod
    def list_platform_admins():
        database = PlatformService._database()

        result = (
            database.table("platform_admin_assignments")
            .select(
                "profile_id,profiles(id,full_name,phone)"
            )
            .order("profile_id")
            .execute()
        )

        return result.data or []

    @staticmethod
    def assign_platform_admin(
        profile_id,
        actor_id,
        access_token
    ):
        return PlatformService._call_user_rpc(
            "assign_platform_admin",
            {"p_profile_id": profile_id},
            access_token
        )

    @staticmethod
    def revoke_platform_admin(
        profile_id,
        actor_id,
        access_token
    ):
        return PlatformService._call_user_rpc(
            "revoke_platform_admin",
            {"p_profile_id": profile_id},
            access_token
        )
