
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
            raise ValueError(
                "An authenticated access token is required."
            )

        supabase_url = os.getenv("SUPABASE_URL")
        anon_key = os.getenv("SUPABASE_ANON_KEY")

        if not supabase_url or not anon_key:
            raise RuntimeError(
                "Supabase public configuration is missing."
            )

        response = requests.post(
            f"{supabase_url.rstrip('/')}/rest/v1/rpc/{function_name}",
            json=payload,
            headers={
                "apikey": anon_key,
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            timeout=20,
        )

        if response.status_code >= 400:
            try:
                body = response.json()
                message = (
                    body.get("message")
                    or body.get("hint")
                    or body.get("details")
                )
            except (ValueError, AttributeError):
                message = None

            raise ValueError(
                message or "Platform administrator operation failed."
            )

        if not response.content:
            return {"success": True}

        try:
            return response.json()
        except ValueError:
            return {
                "success": True,
                "message": response.text
            }

    @staticmethod
    def list_hospitals(status=None):
        query = (
            PlatformService._database()
            .table("hospitals")
            .select("*")
        )

        if status:
            query = query.eq("status", status)

        result = query.order(
            "created_at",
            desc=True
        ).execute()

        return result.data or []

    @staticmethod
    def update_hospital_status(hospital_id, status, actor_id):
        allowed = {
            "pending",
            "active",
            "suspended",
            "rejected"
        }

        if status not in allowed:
            raise ValueError("Invalid hospital status.")

        database = PlatformService._database()

        existing = (
            database
            .table("hospitals")
            .select("id,status")
            .eq("id", hospital_id)
            .maybe_single()
            .execute()
        )

        if not existing.data:
            raise ValueError("Hospital not found.")

        result = (
            database
            .table("hospitals")
            .update({"status": status})
            .eq("id", hospital_id)
            .execute()
        )

        updated = result.data[0] if result.data else None

        if not updated:
            raise RuntimeError(
                "Hospital status was not updated."
            )

        database.table("audit_logs").insert({
            "actor_id": actor_id,
            "action": "hospital.status_updated",
            "entity_type": "hospital",
            "entity_id": hospital_id,
            "metadata": {
                "previous_status": existing.data.get("status"),
                "new_status": status,
            },
        }).execute()

        return updated

    @staticmethod
    def list_platform_admins():
        database = PlatformService._database()

        # Retrieve platform administrator assignments.
        assignments = (
            database
            .table("platform_admin_assignments")
            .select("profile_id")
            .order("profile_id")
            .execute()
        )

        assignment_rows = assignments.data or []

        if not assignment_rows:
            return []

        # Extract valid profile IDs.
        profile_ids = [
            row["profile_id"]
            for row in assignment_rows
            if row.get("profile_id")
        ]

        if not profile_ids:
            return []

        # Retrieve matching profiles separately.
        profiles = (
            database
            .table("profiles")
            .select("id,full_name,phone")
            .in_("id", profile_ids)
            .execute()
        )

        # Index profiles by their IDs.
        profile_map = {
            profile["id"]: profile
            for profile in (profiles.data or [])
        }

        # Preserve the response structure expected by the frontend.
        administrators = []

        for assignment in assignment_rows:
            profile_id = assignment.get("profile_id")

            administrators.append({
                "profile_id": profile_id,
                "profiles": profile_map.get(profile_id)
            })

        return administrators

    @staticmethod
    def assign_platform_admin(profile_id, actor_id, access_token):
        return PlatformService._call_user_rpc(
            "assign_platform_admin",
            {"p_profile_id": profile_id},
            access_token
        )

    @staticmethod
    def revoke_platform_admin(profile_id, actor_id, access_token):
        return PlatformService._call_user_rpc(
            "revoke_platform_admin",
            {"p_profile_id": profile_id},
            access_token
        )
