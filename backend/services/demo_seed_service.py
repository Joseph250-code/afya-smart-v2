
import secrets
from datetime import datetime, timezone

from ..extensions import get_supabase_admin


class DemoSeedService:
    HOSPITAL_ID = "fc037417-2a6e-4429-9364-ca3729d5cb05"

    PLATFORM_ADMIN_ID = "16d98d51-27f9-400a-a372-78d606b7f97a"

    SEED_MARKER = "AFYA-DEMO-2026-01"

    ROLE_IDS = {
        "doctor": "fbe7e6fd-779d-495c-abe4-cb5d32b05d4d",
        "hospital_admin": "b9e2661f-8cc9-47bf-ab7c-6ba708873b56",
        "lab_technician": "cc83c38a-58d7-4bc9-befb-2ee91b48fb27",
        "nurse": "4af35dba-2f9b-4b95-b6e1-85d5d682cf6a",
        "patient": "cd7238ab-db6c-4e3b-b2ce-4011b9b60e62",
        "pharmacist": "dbb3197c-006b-4fa9-9a47-7974fef65eac",
        "receptionist": "9aa26322-bd14-4d84-8882-38b3bf108e86",
        "platform_admin": "e62c2eb2-4aab-4db7-9ee8-be45b8e63059",
    }

    DEPARTMENTS = {
        "General Medicine": "25b65764-f681-401b-9079-178cb24e3300",
        "Paediatrics": "682b2f42-bf66-4162-b5fc-e865c7d3d264",
        "Maternity": "e2717f14-68d1-4d53-b869-05a9615738af",
        "Laboratory": "4dca5e2f-c9e7-4310-b508-be70e4241fed",
        "Pharmacy": "39e4484d-1d83-4c58-ac20-1544bc3e3172",
    }

    STAFF = [
        {
            "full_name": "Brian Mwangi",
            "email": "brian.mwangi@demo.afyasmart.test",
            "role": "hospital_admin",
            "staff_number": "DEMO-ADM-001",
            "job_title": "Hospital Administrator",
            "department": "Administration",
            "initial_admin": True,
        },
        {
            "full_name": "Faith Wanjiku",
            "email": "faith.wanjiku@demo.afyasmart.test",
            "role": "hospital_admin",
            "staff_number": "DEMO-ADM-002",
            "job_title": "Hospital Administrator",
            "department": "Administration",
            "initial_admin": True,
        },
        {
            "full_name": "Daniel Kamau",
            "email": "daniel.kamau@demo.afyasmart.test",
            "role": "doctor",
            "staff_number": "DEMO-DOC-001",
            "job_title": "General Physician",
            "department": "General Medicine",
        },
        {
            "full_name": "Mercy Njeri",
            "email": "mercy.njeri@demo.afyasmart.test",
            "role": "doctor",
            "staff_number": "DEMO-DOC-002",
            "job_title": "Paediatrician",
            "department": "Paediatrics",
        },
        {
            "full_name": "Peter Kiptoo",
            "email": "peter.kiptoo@demo.afyasmart.test",
            "role": "doctor",
            "staff_number": "DEMO-DOC-003",
            "job_title": "Obstetrician and Gynaecologist",
            "department": "Maternity",
        },
        {
            "full_name": "Alice Atieno",
            "email": "alice.atieno@demo.afyasmart.test",
            "role": "doctor",
            "staff_number": "DEMO-DOC-004",
            "job_title": "Cardiologist",
            "department": "General Medicine",
        },
        {
            "full_name": "Samuel Mutua",
            "email": "samuel.mutua@demo.afyasmart.test",
            "role": "doctor",
            "staff_number": "DEMO-DOC-005",
            "job_title": "Dermatologist",
            "department": "General Medicine",
        },
        {
            "full_name": "Grace Muthoni",
            "email": "grace.muthoni@demo.afyasmart.test",
            "role": "nurse",
            "staff_number": "DEMO-NUR-001",
            "job_title": "Registered Nurse",
            "department": "General Medicine",
        },
        {
            "full_name": "Kevin Omondi",
            "email": "kevin.omondi@demo.afyasmart.test",
            "role": "nurse",
            "staff_number": "DEMO-NUR-002",
            "job_title": "Registered Nurse",
            "department": "General Medicine",
        },
        {
            "full_name": "Esther Chebet",
            "email": "esther.chebet@demo.afyasmart.test",
            "role": "nurse",
            "staff_number": "DEMO-NUR-003",
            "job_title": "Paediatric Nurse",
            "department": "Paediatrics",
        },
        {
            "full_name": "Lucy Wairimu",
            "email": "lucy.wairimu@demo.afyasmart.test",
            "role": "nurse",
            "staff_number": "DEMO-NUR-004",
            "job_title": "Maternity Nurse",
            "department": "Maternity",
        },
        {
            "full_name": "Martin Kiplagat",
            "email": "martin.kiplagat@demo.afyasmart.test",
            "role": "nurse",
            "staff_number": "DEMO-NUR-005",
            "job_title": "Maternity Nurse",
            "department": "Maternity",
        },
        {
            "full_name": "Dennis Ochieng",
            "email": "dennis.ochieng@demo.afyasmart.test",
            "role": "lab_technician",
            "staff_number": "DEMO-LAB-001",
            "job_title": "Laboratory Technician",
            "department": "Laboratory",
        },
        {
            "full_name": "Sheila Nyambura",
            "email": "sheila.nyambura@demo.afyasmart.test",
            "role": "lab_technician",
            "staff_number": "DEMO-LAB-002",
            "job_title": "Laboratory Technician",
            "department": "Laboratory",
        },
        {
            "full_name": "Patrick Maina",
            "email": "patrick.maina@demo.afyasmart.test",
            "role": "pharmacist",
            "staff_number": "DEMO-PHA-001",
            "job_title": "Pharmacist",
            "department": "Pharmacy",
        },
        {
            "full_name": "Caroline Akinyi",
            "email": "caroline.akinyi@demo.afyasmart.test",
            "role": "pharmacist",
            "staff_number": "DEMO-PHA-002",
            "job_title": "Pharmacist",
            "department": "Pharmacy",
        },
    ]

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @classmethod
    def _get_user_metadata(cls, user):
        metadata = getattr(user, "user_metadata", None)

        if metadata is None and isinstance(user, dict):
            metadata = user.get("user_metadata")

        return metadata or {}

    @classmethod
    def _get_user_id(cls, user):
        if isinstance(user, dict):
            return user.get("id")

        return getattr(user, "id", None)

    @classmethod
    def _list_auth_users(cls, admin):
        """
        Retrieve existing Supabase Auth users.
        """
        result = admin.auth.admin.list_users(
            page=1,
            per_page=1000,
        )

        if isinstance(result, list):
            return result

        if isinstance(result, dict):
            return result.get("users", [])

        return getattr(result, "users", []) or []

    @classmethod
    def _find_existing_demo_user(cls, users, email):
        for user in users:
            user_email = (
                user.get("email")
                if isinstance(user, dict)
                else getattr(user, "email", None)
            )

            if (
                isinstance(user_email, str)
                and user_email.lower() == email.lower()
            ):
                metadata = cls._get_user_metadata(user)

                if (
                    metadata.get("demo_seed_key") == cls.SEED_MARKER
                    and metadata.get("demo_hospital_id") == cls.HOSPITAL_ID
                ):
                    return user

                raise ValueError(
                    f"Email {email} already belongs to an account "
                    "that was not created by this demo seeder. "
                    "No existing account was modified."
                )

        return None

    @classmethod
    def _create_or_reuse_auth_user(cls, admin, users, staff):
        """
        Create a demo account or safely reuse an account
        previously created by this seeder.
        """
        email = staff["email"]

        existing_user = cls._find_existing_demo_user(
            users,
            email,
        )

        if existing_user:
            user_id = cls._get_user_id(existing_user)

            if not user_id:
                raise RuntimeError(
                    f"Could not retrieve user ID for {email}."
                )

            return user_id, None, False

        temporary_password = secrets.token_urlsafe(32)

        result = admin.auth.admin.create_user({
            "email": email,
            "password": temporary_password,
            "email_confirm": True,
            "user_metadata": {
                "full_name": staff["full_name"],
                "account_type": "staff",
                "demo_seed_key": cls.SEED_MARKER,
                "demo_hospital_id": cls.HOSPITAL_ID,
            },
        })

        user = getattr(result, "user", None)

        if user is None and isinstance(result, dict):
            user = result.get("user")

        if not user:
            raise RuntimeError(
                f"Supabase did not return a user for {email}."
            )

        user_id = cls._get_user_id(user)

        if not user_id:
            raise RuntimeError(
                f"Supabase did not return a user ID for {email}."
            )

        users.append(user)

        return user_id, temporary_password, True

    @classmethod
    def _ensure_membership(cls, admin, user_id, staff):
        """
        Create or reuse the hospital membership.

        Initial hospital administrators are activated
        by the existing Platform Administrator.
        Other staff remain pending approval.
        """
        role_id = cls.ROLE_IDS.get(staff["role"])

        if not role_id:
            raise ValueError(
                f"Unknown staff role: {staff['role']}"
            )

        result = (
            admin.table("hospital_memberships")
            .select("id, membership_status")
            .eq("hospital_id", cls.HOSPITAL_ID)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        now = cls._now()
        initial_admin = staff.get("initial_admin", False)

        if result.data:
            membership = result.data[0]
            membership_id = membership["id"]

            if initial_admin:
                admin.table("hospital_memberships").update({
                    "role_id": role_id,
                    "membership_status": "active",
                    "approved_by": cls.PLATFORM_ADMIN_ID,
                    "approved_at": now,
                    "joined_at": now,
                }).eq("id", membership_id).execute()

            return membership_id

        membership_data = {
            "hospital_id": cls.HOSPITAL_ID,
            "user_id": user_id,
            "role_id": role_id,
            "membership_status": (
                "active" if initial_admin else "pending"
            ),
            "is_primary": False,
        }

        if initial_admin:
            membership_data.update({
                "approved_by": cls.PLATFORM_ADMIN_ID,
                "approved_at": now,
                "joined_at": now,
            })

        result = (
            admin.table("hospital_memberships")
            .insert(membership_data)
            .execute()
        )

        if not result.data:
            raise RuntimeError(
                f"Could not create membership for {staff['email']}."
            )

        return result.data[0]["id"]

    @classmethod
    def _ensure_staff_application(cls, admin, membership_id, staff):
        """
        Create a pending staff application.

        The application is linked through membership_id.
        The staff_applications table does not use hospital_id.
        """
        result = (
            admin.table("staff_applications")
            .select("id, application_status")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        if result.data:
            return result.data[0]["id"]

        application_data = {
            "membership_id": membership_id,
            "requested_department": staff.get("department"),
            "application_status": "pending",
        }

        result = (
            admin.table("staff_applications")
            .insert(application_data)
            .execute()
        )

        if not result.data:
            raise RuntimeError(
                f"Could not create staff application for "
                f"{staff['email']}."
            )

        return result.data[0]["id"]

    @classmethod
    def _ensure_staff_profile(cls, admin, membership_id, staff):
        """
        Create or reuse staff profiles for the two
        initial hospital administrators.
        """
        result = (
            admin.table("staff_profiles")
            .select("id")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        if result.data:
            return result.data[0]["id"]

        profile_data = {
            "membership_id": membership_id,
            "staff_number": staff["staff_number"],
            "department": staff.get("department"),
            "job_title": staff.get("job_title"),
            "employment_status": "active",
        }

        result = (
            admin.table("staff_profiles")
            .insert(profile_data)
            .execute()
        )

        if not result.data:
            raise RuntimeError(
                f"Could not create staff profile for "
                f"{staff['email']}."
            )

        return result.data[0]["id"]

    @classmethod
    def seed_staff(cls):
        """
        Seed all 16 demo staff accounts.

        Results:
        - 2 active hospital administrators.
        - 14 staff awaiting hospital administrator approval.
        - Temporary passwords for newly created accounts only.

        Existing Platform Administrator account is preserved.
        """
        admin = get_supabase_admin()

        # Verify the Platform Administrator exists.
        platform_admin = (
            admin.table("profiles")
            .select("id")
            .eq("id", cls.PLATFORM_ADMIN_ID)
            .limit(1)
            .execute()
        )

        if not platform_admin.data:
            raise ValueError(
                "The configured Platform Administrator profile "
                "was not found. Demo seeding has been stopped."
            )

        # Verify the demo hospital exists.
        hospital = (
            admin.table("hospitals")
            .select("id, name")
            .eq("id", cls.HOSPITAL_ID)
            .limit(1)
            .execute()
        )

        if not hospital.data:
            raise ValueError(
                "Afya Smart Demo Hospital was not found. "
                "Create the demo hospital before seeding staff."
            )

        # Verify all required roles exist.
        role_result = (
            admin.table("roles")
            .select("id")
            .in_("id", list(cls.ROLE_IDS.values()))
            .execute()
        )

        existing_role_ids = {
            role["id"] for role in (role_result.data or [])
        }

        missing_roles = (
            set(cls.ROLE_IDS.values()) - existing_role_ids
        )

        if missing_roles:
            raise ValueError(
                "One or more required staff roles are missing. "
                "Check the roles table before seeding."
            )

        # Load existing Auth users once.
        users = cls._list_auth_users(admin)

        created_accounts = []
        reused_accounts = []
        active_admins = []
        pending_staff = []
        credentials = []

        for staff in cls.STAFF:
            user_id, temporary_password, created = (
                cls._create_or_reuse_auth_user(
                    admin,
                    users,
                    staff,
                )
            )

            membership_id = cls._ensure_membership(
                admin,
                user_id,
                staff,
            )

            if staff.get("initial_admin"):
                cls._ensure_staff_profile(
                    admin,
                    membership_id,
                    staff,
                )

                active_admins.append({
                    "full_name": staff["full_name"],
                    "email": staff["email"],
                    "role": staff["role"],
                    "membership_status": "active",
                })

            else:
                cls._ensure_staff_application(
                    admin,
                    membership_id,
                    staff,
                )

                pending_staff.append({
                    "full_name": staff["full_name"],
                    "email": staff["email"],
                    "role": staff["role"],
                    "department": staff.get("department"),
                    "membership_status": "pending",
                    "application_status": "pending",
                })

            if created:
                created_accounts.append(staff["email"])

                credentials.append({
                    "full_name": staff["full_name"],
                    "email": staff["email"],
                    "temporary_password": temporary_password,
                    "role": staff["role"],
                })
            else:
                reused_accounts.append(staff["email"])

        return {
            "hospital": {
                "id": cls.HOSPITAL_ID,
                "name": hospital.data[0]["name"],
            },
            "summary": {
                "total_staff": len(cls.STAFF),
                "created_accounts": len(created_accounts),
                "reused_accounts": len(reused_accounts),
                "active_hospital_administrators": len(active_admins),
                "pending_staff_approval": len(pending_staff),
            },
            "active_hospital_administrators": active_admins,
            "pending_staff": pending_staff,
            "created_accounts": created_accounts,
            "reused_accounts": reused_accounts,
            "temporary_credentials": credentials,
            "message": (
                "Demo staff seeding completed. "
                "New account passwords are shown only in this response. "
                "Store them securely."
            ),
        }
