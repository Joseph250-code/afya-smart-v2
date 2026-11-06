
from ..extensions import get_supabase_admin
from .hospital_service import HospitalService


class PlatformService:

    @staticmethod
    def _db():
        return get_supabase_admin()

    @staticmethod
    def _require_admin(profile_id):
        HospitalService._require_platform_admin(profile_id)

    @staticmethod
    def _pagination(limit=20, offset=0):
        limit = HospitalService._limit(limit)

        try:
            offset = int(offset)
        except (TypeError, ValueError):
            raise ValueError("Invalid pagination offset")

        if offset < 0:
            raise ValueError("Pagination offset cannot be negative")

        return limit, offset

    @staticmethod
    def list_hospitals(
        requester_id,
        status=None,
        county=None,
        search=None,
        limit=20,
        offset=0
    ):
        PlatformService._require_admin(requester_id)

        limit, offset = PlatformService._pagination(limit, offset)

        query = (
            PlatformService._db()
            .table("hospitals")
            .select("*")
        )

        if status:
            if status not in HospitalService.VALID_HOSPITAL_STATUSES:
                raise ValueError("Invalid hospital status")

            query = query.eq("status", status)

        if county:
            county = HospitalService._validate_text(
                county,
                "County",
                100
            )
            query = query.ilike("county", f"%{county}%")

        if search:
            search = HospitalService._validate_text(
                search,
                "Search term",
                100
            )
            query = query.ilike("name", f"%{search}%")

        return (
            query
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
            .data or []
        )

    @staticmethod
    def get_hospital_overview(hospital_id, requester_id):
        PlatformService._require_admin(requester_id)

        hospital = HospitalService._get_hospital(hospital_id)

        memberships = (
            PlatformService._db()
            .table("hospital_memberships")
            .select(
                "id,membership_status,role_id,user_id,is_primary,created_at"
            )
            .eq("hospital_id", hospital["id"])
            .order("created_at", desc=True)
            .execute()
            .data or []
        )

        departments = (
            PlatformService._db()
            .table("departments")
            .select(
                "id,name,code,status,head_profile_id,created_at"
            )
            .eq("hospital_id", hospital["id"])
            .order("name")
            .execute()
            .data or []
        )

        status_counts = {
            "pending": 0,
            "active": 0,
            "suspended": 0,
            "rejected": 0
        }

        for membership in memberships:
            status = membership.get("membership_status")

            if status in status_counts:
                status_counts[status] += 1

        return {
            "hospital": hospital,
            "membership_summary": {
                "total": len(memberships),
                "by_status": status_counts
            },
            "department_summary": {
                "total": len(departments),
                "active": sum(
                    1 for department in departments
                    if department.get("status") == "active"
                ),
                "inactive": sum(
                    1 for department in departments
                    if department.get("status") == "inactive"
                )
            },
            "departments": departments,
            "memberships": memberships
        }

    @staticmethod
    def review_hospital(hospital_id, action, reviewer_id):
        PlatformService._require_admin(reviewer_id)

        return HospitalService.review_hospital(
            hospital_id,
            action,
            reviewer_id
        )

    @staticmethod
    def list_administrators(requester_id, limit=20, offset=0):
        PlatformService._require_admin(requester_id)

        limit, offset = PlatformService._pagination(limit, offset)

        assignments = (
            PlatformService._db()
            .table("platform_admin_assignments")
            .select("*")
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
            .data or []
        )

        administrators = []

        for assignment in assignments:
            profile = (
                PlatformService._db()
                .table("profiles")
                .select("id,full_name,phone,account_status")
                .eq("id", assignment["profile_id"])
                .limit(1)
                .execute()
                .data or []
            )

            administrators.append({
                **assignment,
                "profile": profile[0] if profile else None
            })

        return administrators

    @staticmethod
    def assign_administrator(profile_id, assigned_by):
        PlatformService._require_admin(assigned_by)

        return HospitalService.assign_platform_admin(
            profile_id,
            assigned_by
        )

    @staticmethod
    def remove_administrator(profile_id, requester_id):
        PlatformService._require_admin(requester_id)

        profile_id = HospitalService._validate_uuid(
            profile_id,
            "profile ID"
        )

        requester_id = HospitalService._validate_uuid(
            requester_id,
            "requester ID"
        )

        if profile_id == requester_id:
            raise PermissionError(
                "You cannot remove your own platform administrator access"
            )

        assignments = (
            PlatformService._db()
            .table("platform_admin_assignments")
            .select("profile_id")
            .execute()
            .data or []
        )

        if len(assignments) <= 1:
            raise PermissionError(
                "The final platform administrator cannot be removed"
            )

        return HospitalService.remove_platform_admin(
            profile_id,
            requester_id
        )
