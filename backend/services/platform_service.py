
from ..extensions import get_supabase_admin
from .audit_service import AuditService


class PlatformService:

    @staticmethod
    def _database():
        database = get_supabase_admin()

        if database is None:
            raise RuntimeError(
                "Database connection is unavailable."
            )

        return database

    @staticmethod
    def list_hospitals(status=None):
        database = PlatformService._database()

        query = (
            database
            .table("hospitals")
            .select("id,name,slug,status")
            .order("name")
        )

        if status:
            allowed_statuses = {
                "pending",
                "active",
                "suspended",
                "rejected"
            }

            if status not in allowed_statuses:
                raise ValueError(
                    "Invalid hospital status filter."
                )

            query = query.eq("status", status)

        response = query.execute()

        return response.data or []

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
            raise ValueError(
                "Invalid hospital status."
            )

        database = PlatformService._database()

        existing = (
            database
            .table("hospitals")
            .select("id,name,status")
            .eq("id", hospital_id)
            .maybe_single()
            .execute()
        )

        hospital = existing.data

        if not hospital:
            raise ValueError("Hospital not found.")

        response = (
            database
            .table("hospitals")
            .update({"status": status})
            .eq("id", hospital_id)
            .execute()
        )

        updated = response.data[0] if response.data else None

        if not updated:
            raise RuntimeError(
                "Hospital status could not be updated."
            )

        AuditService.log(
            action="platform.hospital.status_changed",
            entity_type="hospital",
            entity_id=hospital_id,
            actor_id=actor_id,
            metadata={
                "previous_status": hospital["status"],
                "new_status": status
            }
        )

        return updated

    @staticmethod
    def list_platform_admins():
        database = PlatformService._database()

        response = (
            database
            .table("platform_admin_assignments")
            .select("profile_id")
            .order("profile_id")
            .execute()
        )

        return response.data or []

    @staticmethod
    def assign_platform_admin(
        profile_id,
        actor_id
    ):
        if not profile_id:
            raise ValueError(
                "A profile ID is required."
            )

        database = PlatformService._database()

        profile_response = (
            database
            .table("profiles")
            .select("id")
            .eq("id", profile_id)
            .maybe_single()
            .execute()
        )

        if not profile_response.data:
            raise ValueError(
                "The target profile does not exist."
            )

        existing = (
            database
            .table("platform_admin_assignments")
            .select("profile_id")
            .eq("profile_id", profile_id)
            .maybe_single()
            .execute()
        )

        if existing.data:
            raise ValueError(
                "This profile is already a platform administrator."
            )

        response = (
            database
            .table("platform_admin_assignments")
            .insert({
                "profile_id": profile_id
            })
            .execute()
        )

        assignment = response.data[0] if response.data else None

        if not assignment:
            raise RuntimeError(
                "Platform administrator assignment failed."
            )

        AuditService.log(
            action="platform.admin.assigned",
            entity_type="platform_admin_assignment",
            entity_id=profile_id,
            actor_id=actor_id,
            metadata={
                "target_profile_id": profile_id
            }
        )

        return assignment

    @staticmethod
    def revoke_platform_admin(
        profile_id,
        actor_id
    ):
        if not profile_id:
            raise ValueError(
                "A profile ID is required."
            )

        if str(profile_id) == str(actor_id):
            raise ValueError(
                "You cannot revoke your own platform administrator access."
            )

        database = PlatformService._database()

        existing = (
            database
            .table("platform_admin_assignments")
            .select("profile_id")
            .eq("profile_id", profile_id)
            .maybe_single()
            .execute()
        )

        if not existing.data:
            raise ValueError(
                "Platform administrator assignment not found."
            )

        # This count check is a safeguard, not an atomic guarantee.
        # Production revocation should use a database function that
        # locks the assignment set and prevents removal of the last
        # platform administrator.
        all_admins = (
            database
            .table("platform_admin_assignments")
            .select("profile_id")
            .execute()
        )

        assignments = all_admins.data or []

        if len(assignments) <= 1:
            raise ValueError(
                "The last platform administrator cannot be revoked."
            )

        response = (
            database
            .table("platform_admin_assignments")
            .delete()
            .eq("profile_id", profile_id)
            .execute()
        )

        AuditService.log(
            action="platform.admin.revoked",
            entity_type="platform_admin_assignment",
            entity_id=profile_id,
            actor_id=actor_id,
            metadata={
                "target_profile_id": profile_id
            }
        )

        return {
            "success": True,
            "message": "Platform administrator access revoked."
        }
