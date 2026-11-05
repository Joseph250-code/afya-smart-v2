import re

from ..extensions import get_supabase_admin


class HospitalService:

    @staticmethod
    def create_slug(name):
        slug = re.sub(
            r"[^a-z0-9]+",
            "-",
            name.lower()
        ).strip("-")

        return slug

    @staticmethod
    def get_hospital_by_id(hospital_id):
        response = (
            get_supabase_admin()
            .table("hospitals")
            .select("*")
            .eq("id", hospital_id)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def get_hospital_by_slug(slug):
        response = (
            get_supabase_admin()
            .table("hospitals")
            .select("*")
            .eq("slug", slug)
            .limit(1)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def list_active_hospitals():
        response = (
            get_supabase_admin()
            .table("hospitals")
            .select("*")
            .eq("status", "active")
            .order("name")
            .execute()
        )

        return response.data or []

    @staticmethod
    def list_pending_hospitals():
        response = (
            get_supabase_admin()
            .table("hospitals")
            .select("*")
            .eq("status", "pending")
            .order("created_at")
            .execute()
        )

        return response.data or []

    @staticmethod
    def register_hospital(
        name,
        created_by,
        email=None,
        phone=None,
        address=None,
        county=None,
        registration_number=None
    ):
        slug = HospitalService.create_slug(name)

        existing = HospitalService.get_hospital_by_slug(slug)

        if existing:
            raise ValueError(
                "A hospital with a similar name already exists"
            )

        data = {
            "name": name,
            "slug": slug,
            "created_by": created_by,
            "status": "pending",
            "country": "Kenya"
        }

        optional_fields = {
            "email": email,
            "phone": phone,
            "address": address,
            "county": county,
            "registration_number": registration_number
        }

        for field, value in optional_fields.items():
            if value:
                data[field] = value

        response = (
            get_supabase_admin()
            .table("hospitals")
            .insert(data)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def update_hospital(hospital_id, updates):
        allowed_fields = {
            "name",
            "email",
            "phone",
            "address",
            "county",
            "registration_number"
        }

        data = {
            key: value
            for key, value in updates.items()
            if key in allowed_fields
        }

        if not data:
            raise ValueError("No valid hospital fields provided")

        if "name" in data:
            data["slug"] = HospitalService.create_slug(data["name"])

        response = (
            get_supabase_admin()
            .table("hospitals")
            .update(data)
            .eq("id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def update_hospital_status(hospital_id, status):
        allowed_statuses = {
            "active",
            "suspended",
            "rejected"
        }

        if status not in allowed_statuses:
            raise ValueError("Invalid hospital status")

        response = (
            get_supabase_admin()
            .table("hospitals")
            .update({"status": status})
            .eq("id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None
