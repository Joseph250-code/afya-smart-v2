
import re
import uuid

from ..extensions import get_supabase_admin
from .audit_service import AuditService


class HospitalService:

    @staticmethod
    def _database():
        database = get_supabase_admin()

        if database is None:
            raise RuntimeError(
                "Database connection is unavailable."
            )

        return database

    @staticmethod
    def _slugify(value):
        slug = re.sub(
            r"[^a-z0-9]+",
            "-",
            value.lower()
        ).strip("-")

        return slug or f"hospital-{uuid.uuid4().hex[:8]}"

    @staticmethod
    def create_hospital(data, actor_id):
        if not isinstance(data, dict):
            raise ValueError("Invalid hospital data.")

        name = str(data.get("name", "")).strip()

        if not name:
            raise ValueError("Hospital name is required.")

        database = HospitalService._database()

        slug = HospitalService._slugify(
            data.get("slug") or name
        )

        existing = (
            database
            .table("hospitals")
            .select("id")
            .eq("slug", slug)
            .limit(1)
            .execute()
        )

        if existing.data:
            raise ValueError(
                "A hospital with this identifier already exists."
            )

        record = {
            "name": name,
            "slug": slug,
            "status": "pending"
        }

        response = (
            database
            .table("hospitals")
            .insert(record)
            .execute()
        )

        hospital = response.data[0] if response.data else None

        if not hospital:
            raise RuntimeError(
                "Hospital could not be created."
            )

        AuditService.log(
            action="hospital.created",
            entity_type="hospital",
            entity_id=hospital["id"],
            actor_id=actor_id,
            metadata={
                "hospital_name": name,
                "initial_status": "pending"
            }
        )

        return hospital

    @staticmethod
    def list_hospitals():
        database = HospitalService._database()

        response = (
            database
            .table("hospitals")
            .select("id,name,slug,status")
            .order("name")
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_hospital(hospital_id):
        database = HospitalService._database()

        response = (
            database
            .table("hospitals")
            .select("id,name,slug,status")
            .eq("id", hospital_id)
            .maybe_single()
            .execute()
        )

        return response.data

    @staticmethod
    def update_hospital(
        hospital_id,
        data,
        actor_id
    ):
        if not isinstance(data, dict):
            raise ValueError("Invalid hospital data.")

        allowed_fields = {
            "name"
        }

        updates = {
            key: str(value).strip()
            for key, value in data.items()
            if key in allowed_fields and value is not None
        }

        if not updates:
            raise ValueError(
                "No permitted hospital fields were supplied."
            )

        if "name" in updates and not updates["name"]:
            raise ValueError(
                "Hospital name cannot be empty."
            )

        database = HospitalService._database()

        response = (
            database
            .table("hospitals")
            .update(updates)
            .eq("id", hospital_id)
            .execute()
        )

        hospital = response.data[0] if response.data else None

        if not hospital:
            raise ValueError("Hospital not found.")

        AuditService.log(
            action="hospital.updated",
            entity_type="hospital",
            entity_id=hospital_id,
            hospital_id=hospital_id,
            actor_id=actor_id,
            metadata={
                "updated_fields": list(updates.keys())
            }
        )

        return hospital

    @staticmethod
    def list_memberships(hospital_id):
        database = HospitalService._database()

        response = (
            database
            .table("hospital_memberships")
            .select(
                "id,user_id,hospital_id,role_id,"
                "membership_status,is_primary"
            )
            .eq("hospital_id", hospital_id)
            .order("id")
            .execute()
        )

        return response.data or []

    @staticmethod
    def review_membership(
        hospital_id,
        membership_id,
        decision,
        actor_id
    ):
        if decision not in ("active", "rejected"):
            raise ValueError(
                "Membership decision must be active or rejected."
            )

        database = HospitalService._database()

        existing = (
            database
            .table("hospital_memberships")
            .select(
                "id,user_id,hospital_id,membership_status"
            )
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .maybe_single()
            .execute()
        )

        membership = existing.data

        if not membership:
            raise ValueError(
                "Membership not found for this hospital."
            )

        if membership["membership_status"] not in (
            "pending",
            "rejected",
            "active"
        ):
            raise ValueError(
                "This membership cannot be reviewed."
            )

        response = (
            database
            .table("hospital_memberships")
            .update({
                "membership_status": decision
            })
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        updated = response.data[0] if response.data else None

        if not updated:
            raise RuntimeError(
                "Membership review could not be completed."
            )

        AuditService.log(
            action=f"hospital.membership.{decision}",
            entity_type="hospital_membership",
            entity_id=membership_id,
            hospital_id=hospital_id,
            actor_id=actor_id,
            metadata={
                "target_user_id": membership["user_id"]
            }
        )

        return updated

    @staticmethod
    def set_primary_membership(
        membership_id,
        user_id
    ):
        database = HospitalService._database()

        existing = (
            database
            .table("hospital_memberships")
            .select("id,user_id,hospital_id,membership_status")
            .eq("id", membership_id)
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )

        membership = existing.data

        if not membership:
            raise ValueError("Membership not found.")

        if membership["membership_status"] != "active":
            raise ValueError(
                "Only active memberships can be primary."
            )

        (
            database
            .table("hospital_memberships")
            .update({"is_primary": False})
            .eq("user_id", user_id)
            .execute()
        )

        response = (
            database
            .table("hospital_memberships")
            .update({"is_primary": True})
            .eq("id", membership_id)
            .eq("user_id", user_id)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def remove_membership(
        membership_id,
        hospital_id,
        actor_id
    ):
        database = HospitalService._database()

        existing = (
            database
            .table("hospital_memberships")
            .select("id,user_id,hospital_id")
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .maybe_single()
            .execute()
        )

        membership = existing.data

        if not membership:
            raise ValueError(
                "Membership not found for this hospital."
            )

        response = (
            database
            .table("hospital_memberships")
            .delete()
            .eq("id", membership_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        AuditService.log(
            action="hospital.membership.removed",
            entity_type="hospital_membership",
            entity_id=membership_id,
            hospital_id=hospital_id,
            actor_id=actor_id,
            metadata={
                "target_user_id": membership["user_id"]
            }
        )

        return {
            "success": True,
            "message": "Hospital membership removed."
        }

    @staticmethod
    def create_department(
        hospital_id,
        data,
        actor_id
    ):
        if not isinstance(data, dict):
            raise ValueError("Invalid department data.")

        name = str(data.get("name", "")).strip()

        if not name:
            raise ValueError("Department name is required.")

        database = HospitalService._database()

        record = {
            "hospital_id": hospital_id,
            "name": name,
            "description": data.get("description")
        }

        response = (
            database
            .table("departments")
            .insert(record)
            .execute()
        )

        department = response.data[0] if response.data else None

        if not department:
            raise RuntimeError(
                "Department could not be created."
            )

        AuditService.log(
            action="hospital.department.created",
            entity_type="department",
            entity_id=department["id"],
            hospital_id=hospital_id,
            actor_id=actor_id
        )

        return department

    @staticmethod
    def list_departments(hospital_id):
        database = HospitalService._database()

        response = (
            database
            .table("departments")
            .select("id,hospital_id,name,description")
            .eq("hospital_id", hospital_id)
            .order("name")
            .execute()
        )

        return response.data or []

    @staticmethod
    def update_department(
        department_id,
        data,
        hospital_id,
        actor_id
    ):
        if not isinstance(data, dict):
            raise ValueError("Invalid department data.")

        allowed_fields = {
            "name",
            "description"
        }

        updates = {
            key: value
            for key, value in data.items()
            if key in allowed_fields
        }

        if not updates:
            raise ValueError(
                "No permitted department fields supplied."
            )

        if "name" in updates:
            updates["name"] = str(
                updates["name"]
            ).strip()

            if not updates["name"]:
                raise ValueError(
                    "Department name cannot be empty."
                )

        database = HospitalService._database()

        response = (
            database
            .table("departments")
            .update(updates)
            .eq("id", department_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        department = response.data[0] if response.data else None

        if not department:
            raise ValueError(
                "Department not found in this hospital."
            )

        AuditService.log(
            action="hospital.department.updated",
            entity_type="department",
            entity_id=department_id,
            hospital_id=hospital_id,
            actor_id=actor_id,
            metadata={
                "updated_fields": list(updates.keys())
            }
        )

        return department

    @staticmethod
    def delete_department(
        department_id,
        hospital_id,
        actor_id
    ):
        database = HospitalService._database()

        existing = (
            database
            .table("departments")
            .select("id,name")
            .eq("id", department_id)
            .eq("hospital_id", hospital_id)
            .maybe_single()
            .execute()
        )

        if not existing.data:
            raise ValueError(
                "Department not found in this hospital."
            )

        response = (
            database
            .table("departments")
            .delete()
            .eq("id", department_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        AuditService.log(
            action="hospital.department.deleted",
            entity_type="department",
            entity_id=department_id,
            hospital_id=hospital_id,
            actor_id=actor_id,
            metadata={
                "department_name": existing.data["name"]
            }
        )

        return {
            "success": True,
            "message": "Department deleted."
        }
