
import re
from datetime import datetime, timezone
from uuid import UUID

from ..extensions import get_supabase_admin


class HospitalService:

    VALID_HOSPITAL_STATUSES = {
        "pending",
        "active",
        "suspended",
        "rejected"
    }

    VALID_MEMBERSHIP_STATUSES = {
        "pending",
        "active",
        "suspended",
        "rejected"
    }

    VALID_DEPARTMENT_STATUSES = {
        "active",
        "inactive"
    }

    PROTECTED_ROLES = {
        "platform_admin",
        "hospital_admin"
    }

    @staticmethod
    def _db():
        return get_supabase_admin()

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _validate_uuid(value, field_name):
        try:
            return str(UUID(str(value)))
        except (ValueError, TypeError, AttributeError):
            raise ValueError(f"Invalid {field_name}")

    @staticmethod
    def _validate_text(value, field_name, max_length=255, required=True):
        if value is None:
            if required:
                raise ValueError(f"{field_name} is required")
            return None

        value = str(value).strip()

        if required and not value:
            raise ValueError(f"{field_name} is required")

        if not value:
            return None

        if len(value) > max_length:
            raise ValueError(
                f"{field_name} cannot exceed {max_length} characters"
            )

        return value

    @staticmethod
    def _limit(limit, maximum=100):
        try:
            limit = int(limit)
        except (TypeError, ValueError):
            limit = 20

        return max(1, min(limit, maximum))

    @staticmethod
    def _slugify(value):
        slug = re.sub(
            r"[^a-z0-9]+",
            "-",
            value.lower()
        ).strip("-")

        if not slug:
            raise ValueError("A valid hospital name is required")

        return slug[:150]

    @staticmethod
    def _get_profile(profile_id):
        profile_id = HospitalService._validate_uuid(
            profile_id,
            "profile ID"
        )

        response = (
            HospitalService._db()
            .table("profiles")
            .select("id,full_name,phone,account_status")
            .eq("id", profile_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError("User profile was not found")

        profile = response.data[0]

        if profile.get("account_status") not in {
            "active",
            "verified"
        }:
            raise ValueError("This user account is not active")

        return profile

    @staticmethod
    def _get_role(role_id=None, role_code=None):
        query = (
            HospitalService._db()
            .table("roles")
            .select("id,code,name,role_scope")
        )

        if role_id:
            query = query.eq(
                "id",
                HospitalService._validate_uuid(
                    role_id,
                    "role ID"
                )
            )
        elif role_code:
            query = query.eq("code", role_code)
        else:
            raise ValueError("A role ID or role code is required")

        response = query.limit(1).execute()

        if not response.data:
            raise ValueError("The requested role does not exist")

        return response.data[0]

    @staticmethod
    def _is_platform_admin(profile_id):
        profile_id = HospitalService._validate_uuid(
            profile_id,
            "profile ID"
        )

        response = (
            HospitalService._db()
            .table("platform_admin_assignments")
            .select("profile_id")
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        )

        return bool(response.data)

    @staticmethod
    def _require_platform_admin(profile_id):
        if not HospitalService._is_platform_admin(profile_id):
            raise PermissionError(
                "Platform administrator access is required"
            )

    @staticmethod
    def _is_hospital_admin(profile_id, hospital_id):
        profile_id = HospitalService._validate_uuid(
            profile_id,
            "profile ID"
        )

        hospital_id = HospitalService._validate_uuid(
            hospital_id,
            "hospital ID"
        )

        role = HospitalService._get_role(
            role_code="hospital_admin"
        )

        response = (
            HospitalService._db()
            .table("hospital_memberships")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("user_id", profile_id)
            .eq("role_id", role["id"])
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        return bool(response.data)

    @staticmethod
    def _require_hospital_admin(profile_id, hospital_id):
        if HospitalService._is_platform_admin(profile_id):
            return

        if not HospitalService._is_hospital_admin(
            profile_id,
            hospital_id
        ):
            raise PermissionError(
                "Active hospital administrator access is required"
            )

    @staticmethod
    def _get_hospital(hospital_id):
        hospital_id = HospitalService._validate_uuid(
            hospital_id,
            "hospital ID"
        )

        response = (
            HospitalService._db()
            .table("hospitals")
            .select("*")
            .eq("id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError("Hospital was not found")

        return response.data[0]

    @staticmethod
    def _get_membership(membership_id):
        membership_id = HospitalService._validate_uuid(
            membership_id,
            "membership ID"
        )

        response = (
            HospitalService._db()
            .table("hospital_memberships")
            .select("*")
            .eq("id", membership_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError("Hospital membership was not found")

        return response.data[0]

    @staticmethod
    def _get_department(department_id):
        department_id = HospitalService._validate_uuid(
            department_id,
            "department ID"
        )

        response = (
            HospitalService._db()
            .table("departments")
            .select("*")
            .eq("id", department_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError("Department was not found")

        return response.data[0]

    @staticmethod
    def _unique_slug(name):
        base_slug = HospitalService._slugify(name)
        slug = base_slug
        counter = 1

        while True:
            response = (
                HospitalService._db()
                .table("hospitals")
                .select("id")
                .eq("slug", slug)
                .limit(1)
                .execute()
            )

            if not response.data:
                return slug

            counter += 1
            slug = f"{base_slug}-{counter}"

    @staticmethod
    def register_hospital(data, created_by):
        if not isinstance(data, dict):
            raise ValueError("Hospital information must be an object")

        created_by = HospitalService._validate_uuid(
            created_by,
            "creator ID"
        )

        HospitalService._get_profile(created_by)

        name = HospitalService._validate_text(
            data.get("name"),
            "Hospital name",
            200
        )

        email = HospitalService._validate_text(
            data.get("email"),
            "Email",
            255,
            required=False
        )

        phone = HospitalService._validate_text(
            data.get("phone"),
            "Phone",
            30,
            required=False
        )

        registration_number = HospitalService._validate_text(
            data.get("registration_number"),
            "Registration number",
            100,
            required=False
        )

        address = HospitalService._validate_text(
            data.get("address"),
            "Address",
            500,
            required=False
        )

        county = HospitalService._validate_text(
            data.get("county"),
            "County",
            100,
            required=False
        )

        country = HospitalService._validate_text(
            data.get("country") or "Kenya",
            "Country",
            100
        )

        if registration_number:
            existing = (
                HospitalService._db()
                .table("hospitals")
                .select("id")
                .eq("registration_number", registration_number)
                .limit(1)
                .execute()
            )

            if existing.data:
                raise ValueError(
                    "A hospital with this registration number already exists"
                )

        slug = HospitalService._unique_slug(name)

        hospital_data = {
            "name": name,
            "slug": slug,
            "registration_number": registration_number,
            "email": email,
            "phone": phone,
            "address": address,
            "county": county,
            "country": country,
            "status": "pending",
            "created_by": created_by
        }

        hospital_response = (
            HospitalService._db()
            .table("hospitals")
            .insert(hospital_data)
            .execute()
        )

        if not hospital_response.data:
            raise ValueError("Hospital registration could not be completed")

        hospital = hospital_response.data[0]

        try:
            admin_role = HospitalService._get_role(
                role_code="hospital_admin"
            )

            membership_data = {
                "hospital_id": hospital["id"],
                "user_id": created_by,
                "role_id": admin_role["id"],
                "membership_status": "pending",
                "is_primary": True
            }

            (
                HospitalService._db()
                .table("hospital_memberships")
                .insert(membership_data)
                .execute()
            )

        except Exception:
            (
                HospitalService._db()
                .table("hospitals")
                .delete()
                .eq("id", hospital["id"])
                .execute()
            )
            raise

        return {
            "hospital": hospital,
            "membership_status": "pending",
            "message": "Hospital registration submitted for platform approval"
        }

    @staticmethod
    def list_hospitals(
        requester_id,
        status=None,
        county=None,
        limit=20,
        offset=0
    ):
        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        limit = HospitalService._limit(limit)
        offset = max(0, int(offset))

        if status:
            if status not in HospitalService.VALID_HOSPITAL_STATUSES:
                raise ValueError("Invalid hospital status")

        if HospitalService._is_platform_admin(requester_id):
            query = (
                HospitalService._db()
                .table("hospitals")
                .select("*")
            )

            if status:
                query = query.eq("status", status)

            if county:
                county = HospitalService._validate_text(
                    county,
                    "County",
                    100
                )
                query = query.ilike("county", f"%{county}%")

            return (
                query
                .order("created_at", desc=True)
                .range(offset, offset + limit - 1)
                .execute()
                .data or []
            )

        memberships = (
            HospitalService._db()
            .table("hospital_memberships")
            .select("hospital_id")
            .eq("user_id", requester_id)
            .eq("membership_status", "active")
            .execute()
        )

        hospital_ids = list({
            item["hospital_id"]
            for item in (memberships.data or [])
        })

        if not hospital_ids:
            return []

        query = (
            HospitalService._db()
            .table("hospitals")
            .select("*")
            .in_("id", hospital_ids)
        )

        if status:
            query = query.eq("status", status)

        if county:
            county = HospitalService._validate_text(
                county,
                "County",
                100
            )
            query = query.ilike("county", f"%{county}%")

        return (
            query
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
            .data or []
        )

    @staticmethod
    def get_hospital(hospital_id, requester_id):
        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        hospital = HospitalService._get_hospital(hospital_id)

        if HospitalService._is_platform_admin(requester_id):
            return hospital

        membership = (
            HospitalService._db()
            .table("hospital_memberships")
            .select("id")
            .eq("hospital_id", hospital["id"])
            .eq("user_id", requester_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        if membership.data:
            return hospital

        if hospital["status"] == "active":
            return hospital

        raise PermissionError("You cannot access this hospital")

    @staticmethod
    def update_hospital(hospital_id, data, requester_id):
        if not isinstance(data, dict):
            raise ValueError("Hospital information must be an object")

        hospital = HospitalService._get_hospital(hospital_id)

        HospitalService._require_hospital_admin(
            requester_id,
            hospital["id"]
        )

        allowed_fields = {
            "name",
            "email",
            "phone",
            "address",
            "county",
            "country",
            "registration_number"
        }

        updates = {}

        for field in allowed_fields:
            if field not in data:
                continue

            max_length = {
                "name": 200,
                "email": 255,
                "phone": 30,
                "address": 500,
                "county": 100,
                "country": 100,
                "registration_number": 100
            }[field]

            updates[field] = HospitalService._validate_text(
                data[field],
                field.replace("_", " ").title(),
                max_length,
                required=False
            )

        if not updates:
            raise ValueError("No valid hospital fields were provided")

        if "registration_number" in updates and updates["registration_number"]:
            existing = (
                HospitalService._db()
                .table("hospitals")
                .select("id")
                .eq(
                    "registration_number",
                    updates["registration_number"]
                )
                .neq("id", hospital["id"])
                .limit(1)
                .execute()
            )

            if existing.data:
                raise ValueError(
                    "This registration number is already in use"
                )

        updates["updated_at"] = HospitalService._now()

        response = (
            HospitalService._db()
            .table("hospitals")
            .update(updates)
            .eq("id", hospital["id"])
            .execute()
        )

        if not response.data:
            raise ValueError("Hospital could not be updated")

        return response.data[0]

    @staticmethod
    def review_hospital(hospital_id, action, reviewer_id):
        reviewer_id = HospitalService._validate_uuid(
            reviewer_id,
            "reviewer ID"
        )

        HospitalService._require_platform_admin(reviewer_id)

        hospital = HospitalService._get_hospital(hospital_id)

        actions = {
            "approve": "active",
            "reject": "rejected",
            "suspend": "suspended",
            "reactivate": "active"
        }

        if action not in actions:
            raise ValueError("Invalid hospital review action")

        if action == "approve" and hospital["status"] != "pending":
            raise ValueError("Only pending hospitals can be approved")

        if action == "reject" and hospital["status"] != "pending":
            raise ValueError("Only pending hospitals can be rejected")

        if action == "suspend" and hospital["status"] != "active":
            raise ValueError("Only active hospitals can be suspended")

        if action == "reactivate" and hospital["status"] != "suspended":
            raise ValueError("Only suspended hospitals can be reactivated")

        response = (
            HospitalService._db()
            .table("hospitals")
            .update({
                "status": actions[action],
                "updated_at": HospitalService._now()
            })
            .eq("id", hospital["id"])
            .eq("status", hospital["status"])
            .execute()
        )

        if not response.data:
            raise ValueError("Hospital status could not be changed")

        if action in {"approve", "reject"}:
            admin_role = HospitalService._get_role(
                role_code="hospital_admin"
            )

            new_membership_status = (
                "active" if action == "approve" else "rejected"
            )

            membership = (
                HospitalService._db()
                .table("hospital_memberships")
                .select("id")
                .eq("hospital_id", hospital["id"])
                .eq("user_id", hospital["created_by"])
                .eq("role_id", admin_role["id"])
                .eq("membership_status", "pending")
                .limit(1)
                .execute()
            )

            if membership.data:
                now = HospitalService._now()

                update_data = {
                    "membership_status": new_membership_status,
                    "approved_by": reviewer_id,
                    "approved_at": now,
                    "updated_at": now
                }

                if action == "approve":
                    update_data["joined_at"] = now

                (
                    HospitalService._db()
                    .table("hospital_memberships")
                    .update(update_data)
                    .eq("id", membership.data[0]["id"])
                    .eq("membership_status", "pending")
                    .execute()
                )

        return response.data[0]

    @staticmethod
    def request_membership(
        hospital_id,
        requester_id,
        role_code
    ):
        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        hospital = HospitalService._get_hospital(hospital_id)

        if hospital["status"] != "active":
            raise ValueError(
                "Membership requests are only allowed for active hospitals"
            )

        role_code = HospitalService._validate_text(
            role_code,
            "Role code",
            100
        )

        role = HospitalService._get_role(
            role_code=role_code
        )

        if role["code"] in HospitalService.PROTECTED_ROLES:
            raise ValueError(
                "This role requires direct administrative assignment"
            )

        HospitalService._get_profile(requester_id)

        existing = (
            HospitalService._db()
            .table("hospital_memberships")
            .select("id,membership_status")
            .eq("hospital_id", hospital["id"])
            .eq("user_id", requester_id)
            .eq("role_id", role["id"])
            .limit(1)
            .execute()
        )

        if existing.data:
            current = existing.data[0]

            if current["membership_status"] == "pending":
                raise ValueError("A membership request is already pending")

            if current["membership_status"] == "active":
                raise ValueError("You already have this hospital role")

            raise ValueError(
                "An existing membership record must be reviewed by a hospital administrator"
            )

        response = (
            HospitalService._db()
            .table("hospital_memberships")
            .insert({
                "hospital_id": hospital["id"],
                "user_id": requester_id,
                "role_id": role["id"],
                "membership_status": "pending",
                "is_primary": False
            })
            .execute()
        )

        if not response.data:
            raise ValueError("Membership request could not be submitted")

        return response.data[0]

    @staticmethod
    def list_memberships(
        hospital_id,
        requester_id,
        status=None,
        role_code=None,
        limit=50,
        offset=0
    ):
        hospital = HospitalService._get_hospital(hospital_id)

        HospitalService._require_hospital_admin(
            requester_id,
            hospital["id"]
        )

        limit = HospitalService._limit(limit)
        offset = max(0, int(offset))

        query = (
            HospitalService._db()
            .table("hospital_memberships")
            .select(
                "*,profiles(id,full_name,phone),roles(id,code,name)"
            )
            .eq("hospital_id", hospital["id"])
        )

        if status:
            if status not in HospitalService.VALID_MEMBERSHIP_STATUSES:
                raise ValueError("Invalid membership status")

            query = query.eq("membership_status", status)

        if role_code:
            role = HospitalService._get_role(
                role_code=role_code
            )
            query = query.eq("role_id", role["id"])

        return (
            query
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
            .data or []
        )

    @staticmethod
    def review_membership(
        membership_id,
        action,
        reviewer_id
    ):
        reviewer_id = HospitalService._validate_uuid(
            reviewer_id,
            "reviewer ID"
        )

        membership = HospitalService._get_membership(
            membership_id
        )

        HospitalService._require_hospital_admin(
            reviewer_id,
            membership["hospital_id"]
        )

        if membership["user_id"] == reviewer_id:
            raise PermissionError(
                "You cannot approve or change your own membership"
            )

        role = HospitalService._get_role(
            role_id=membership["role_id"]
        )

        if role["code"] in HospitalService.PROTECTED_ROLES:
            raise PermissionError(
                "Protected administrator memberships cannot be managed here"
            )

        transitions = {
            "approve": ("pending", "active"),
            "reject": ("pending", "rejected"),
            "suspend": ("active", "suspended"),
            "reactivate": ("suspended", "active")
        }

        if action not in transitions:
            raise ValueError("Invalid membership review action")

        expected_status, new_status = transitions[action]

        if membership["membership_status"] != expected_status:
            raise ValueError(
                f"Cannot {action} a membership with status "
                f"{membership['membership_status']}"
            )

        now = HospitalService._now()

        update_data = {
            "membership_status": new_status,
            "updated_at": now
        }

        if action in {"approve", "reject"}:
            update_data["approved_by"] = reviewer_id
            update_data["approved_at"] = now

        if action == "approve":
            update_data["joined_at"] = now

        response = (
            HospitalService._db()
            .table("hospital_memberships")
            .update(update_data)
            .eq("id", membership["id"])
            .eq("membership_status", expected_status)
            .execute()
        )

        if not response.data:
            raise ValueError("Membership status could not be changed")

        return response.data[0]

    @staticmethod
    def set_primary_membership(
        membership_id,
        requester_id
    ):
        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        membership = HospitalService._get_membership(
            membership_id
        )

        HospitalService._require_hospital_admin(
            requester_id,
            membership["hospital_id"]
        )

        if membership["membership_status"] != "active":
            raise ValueError("Only active memberships can be primary")

        (
            HospitalService._db()
            .table("hospital_memberships")
            .update({"is_primary": False})
            .eq("user_id", membership["user_id"])
            .eq("hospital_id", membership["hospital_id"])
            .eq("is_primary", True)
            .execute()
        )

        response = (
            HospitalService._db()
            .table("hospital_memberships")
            .update({
                "is_primary": True,
                "updated_at": HospitalService._now()
            })
            .eq("id", membership["id"])
            .eq("membership_status", "active")
            .execute()
        )

        if not response.data:
            raise ValueError("Primary membership could not be updated")

        return response.data[0]

    @staticmethod
    def remove_membership(membership_id, requester_id):
        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        membership = HospitalService._get_membership(
            membership_id
        )

        HospitalService._require_hospital_admin(
            requester_id,
            membership["hospital_id"]
        )

        if membership["user_id"] == requester_id:
            raise PermissionError(
                "You cannot remove your own hospital membership"
            )

        role = HospitalService._get_role(
            role_id=membership["role_id"]
        )

        if role["code"] in HospitalService.PROTECTED_ROLES:
            raise PermissionError(
                "Protected administrator memberships cannot be removed here"
            )

        response = (
            HospitalService._db()
            .table("hospital_memberships")
            .delete()
            .eq("id", membership["id"])
            .execute()
        )

        return bool(response.data)

    @staticmethod
    def create_department(hospital_id, data, requester_id):
        if not isinstance(data, dict):
            raise ValueError("Department information must be an object")

        hospital = HospitalService._get_hospital(hospital_id)

        HospitalService._require_hospital_admin(
            requester_id,
            hospital["id"]
        )

        name = HospitalService._validate_text(
            data.get("name"),
            "Department name",
            150
        )

        code = HospitalService._validate_text(
            data.get("code"),
            "Department code",
            50,
            required=False
        )

        description = HospitalService._validate_text(
            data.get("description"),
            "Description",
            1000,
            required=False
        )

        head_profile_id = data.get("head_profile_id")

        if head_profile_id:
            head_profile_id = HospitalService._validate_uuid(
                head_profile_id,
                "department head profile ID"
            )

            HospitalService._get_profile(head_profile_id)

            active_membership = (
                HospitalService._db()
                .table("hospital_memberships")
                .select("id")
                .eq("hospital_id", hospital["id"])
                .eq("user_id", head_profile_id)
                .eq("membership_status", "active")
                .limit(1)
                .execute()
            )

            if not active_membership.data:
                raise ValueError(
                    "Department head must be an active hospital member"
                )

        response = (
            HospitalService._db()
            .table("departments")
            .insert({
                "hospital_id": hospital["id"],
                "name": name,
                "code": code,
                "description": description,
                "status": "active",
                "head_profile_id": head_profile_id,
                "created_by": HospitalService._validate_uuid(
                    requester_id,
                    "requester ID"
                )
            })
            .execute()
        )

        if not response.data:
            raise ValueError("Department could not be created")

        return response.data[0]

    @staticmethod
    def list_departments(
        hospital_id,
        requester_id,
        status=None,
        limit=100,
        offset=0
    ):
        hospital = HospitalService._get_hospital(hospital_id)

        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        is_platform_admin = HospitalService._is_platform_admin(
            requester_id
        )

        membership = (
            HospitalService._db()
            .table("hospital_memberships")
            .select("id")
            .eq("hospital_id", hospital["id"])
            .eq("user_id", requester_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        if not is_platform_admin and not membership.data:
            raise PermissionError(
                "Active hospital membership is required"
            )

        limit = HospitalService._limit(limit)
        offset = max(0, int(offset))

        query = (
            HospitalService._db()
            .table("departments")
            .select("*,profiles(id,full_name)")
            .eq("hospital_id", hospital["id"])
        )

        if status:
            if status not in HospitalService.VALID_DEPARTMENT_STATUSES:
                raise ValueError("Invalid department status")

            query = query.eq("status", status)

        return (
            query
            .order("name")
            .range(offset, offset + limit - 1)
            .execute()
            .data or []
        )

    @staticmethod
    def update_department(department_id, data, requester_id):
        if not isinstance(data, dict):
            raise ValueError("Department information must be an object")

        department = HospitalService._get_department(
            department_id
        )

        HospitalService._require_hospital_admin(
            requester_id,
            department["hospital_id"]
        )

        updates = {}

        if "name" in data:
            updates["name"] = HospitalService._validate_text(
                data["name"],
                "Department name",
                150
            )

        if "code" in data:
            updates["code"] = HospitalService._validate_text(
                data["code"],
                "Department code",
                50,
                required=False
            )

        if "description" in data:
            updates["description"] = HospitalService._validate_text(
                data["description"],
                "Description",
                1000,
                required=False
            )

        if "status" in data:
            status = data["status"]

            if status not in HospitalService.VALID_DEPARTMENT_STATUSES:
                raise ValueError("Invalid department status")

            updates["status"] = status

        if "head_profile_id" in data:
            head_profile_id = data["head_profile_id"]

            if head_profile_id:
                head_profile_id = HospitalService._validate_uuid(
                    head_profile_id,
                    "department head profile ID"
                )

                HospitalService._get_profile(head_profile_id)

                active_membership = (
                    HospitalService._db()
                    .table("hospital_memberships")
                    .select("id")
                    .eq(
                        "hospital_id",
                        department["hospital_id"]
                    )
                    .eq("user_id", head_profile_id)
                    .eq("membership_status", "active")
                    .limit(1)
                    .execute()
                )

                if not active_membership.data:
                    raise ValueError(
                        "Department head must be an active hospital member"
                    )

            updates["head_profile_id"] = head_profile_id

        if not updates:
            raise ValueError("No department changes were provided")

        updates["updated_at"] = HospitalService._now()

        response = (
            HospitalService._db()
            .table("departments")
            .update(updates)
            .eq("id", department["id"])
            .execute()
        )

        if not response.data:
            raise ValueError("Department could not be updated")

        return response.data[0]

    @staticmethod
    def delete_department(department_id, requester_id):
        department = HospitalService._get_department(
            department_id
        )

        HospitalService._require_hospital_admin(
            requester_id,
            department["hospital_id"]
        )

        response = (
            HospitalService._db()
            .table("departments")
            .delete()
            .eq("id", department["id"])
            .execute()
        )

        return bool(response.data)

    @staticmethod
    def assign_platform_admin(profile_id, assigned_by):
        profile_id = HospitalService._validate_uuid(
            profile_id,
            "profile ID"
        )

        assigned_by = HospitalService._validate_uuid(
            assigned_by,
            "assigner ID"
        )

        HospitalService._require_platform_admin(assigned_by)
        HospitalService._get_profile(profile_id)

        existing = (
            HospitalService._db()
            .table("platform_admin_assignments")
            .select("profile_id")
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        )

        if existing.data:
            raise ValueError(
                "This user is already a platform administrator"
            )

        response = (
            HospitalService._db()
            .table("platform_admin_assignments")
            .insert({
                "profile_id": profile_id,
                "assigned_by": assigned_by
            })
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Platform administrator assignment failed"
            )

        return response.data[0]

    @staticmethod
    def remove_platform_admin(profile_id, requester_id):
        profile_id = HospitalService._validate_uuid(
            profile_id,
            "profile ID"
        )

        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        HospitalService._require_platform_admin(requester_id)

        if profile_id == requester_id:
            raise PermissionError(
                "You cannot remove your own platform administrator access"
            )

        response = (
            HospitalService._db()
            .table("platform_admin_assignments")
            .delete()
            .eq("profile_id", profile_id)
            .execute()
        )

        return bool(response.data)
