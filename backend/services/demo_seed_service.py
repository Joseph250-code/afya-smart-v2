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
        "pharmacist": "dbb3197c-006b-4fa9-9a47-7974fef65eac",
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
            "name": "Brian Mwangi",
            "email": "brian.mwangi@demo.afyasmart.test",
            "role": "hospital_admin",
            "job_title": "Hospital Administrator",
            "department": None,
            "staff_number": "DEMO-ADM-001",
            "initial_admin": True,
        },
        {
            "name": "Faith Wanjiku",
            "email": "faith.wanjiku@demo.afyasmart.test",
            "role": "hospital_admin",
            "job_title": "Hospital Administrator",
            "department": None,
            "staff_number": "DEMO-ADM-002",
            "initial_admin": True,
        },
        {
            "name": "Daniel Kamau",
            "email": "daniel.kamau@demo.afyasmart.test",
            "role": "doctor",
            "job_title": "General Physician",
            "department": "General Medicine",
            "staff_number": "DEMO-DOC-001",
        },
        {
            "name": "Mercy Njeri",
            "email": "mercy.njeri@demo.afyasmart.test",
            "role": "doctor",
            "job_title": "Paediatrician",
            "department": "Paediatrics",
            "staff_number": "DEMO-DOC-002",
        },
        {
            "name": "Peter Kiptoo",
            "email": "peter.kiptoo@demo.afyasmart.test",
            "role": "doctor",
            "job_title": "Obstetrician and Gynaecologist",
            "department": "Maternity",
            "staff_number": "DEMO-DOC-003",
        },
        {
            "name": "Alice Atieno",
            "email": "alice.atieno@demo.afyasmart.test",
            "role": "doctor",
            "job_title": "Cardiologist",
            "department": "General Medicine",
            "staff_number": "DEMO-DOC-004",
        },
        {
            "name": "Samuel Mutua",
            "email": "samuel.mutua@demo.afyasmart.test",
            "role": "doctor",
            "job_title": "Dermatologist",
            "department": "General Medicine",
            "staff_number": "DEMO-DOC-005",
        },
        {
            "name": "Grace Muthoni",
            "email": "grace.muthoni@demo.afyasmart.test",
            "role": "nurse",
            "job_title": "Registered Nurse",
            "department": "General Medicine",
            "staff_number": "DEMO-NUR-001",
        },
        {
            "name": "Kevin Omondi",
            "email": "kevin.omondi@demo.afyasmart.test",
            "role": "nurse",
            "job_title": "Registered Nurse",
            "department": "General Medicine",
            "staff_number": "DEMO-NUR-002",
        },
        {
            "name": "Esther Chebet",
            "email": "esther.chebet@demo.afyasmart.test",
            "role": "nurse",
            "job_title": "Paediatric Nurse",
            "department": "Paediatrics",
            "staff_number": "DEMO-NUR-003",
        },
        {
            "name": "Lucy Wairimu",
            "email": "lucy.wairimu@demo.afyasmart.test",
            "role": "nurse",
            "job_title": "Maternity Nurse",
            "department": "Maternity",
            "staff_number": "DEMO-NUR-004",
        },
        {
            "name": "Martin Kiplagat",
            "email": "martin.kiplagat@demo.afyasmart.test",
            "role": "nurse",
            "job_title": "Maternity Nurse",
            "department": "Maternity",
            "staff_number": "DEMO-NUR-005",
        },
        {
            "name": "Dennis Ochieng",
            "email": "dennis.ochieng@demo.afyasmart.test",
            "role": "lab_technician",
            "job_title": "Laboratory Technician",
            "department": "Laboratory",
            "staff_number": "DEMO-LAB-001",
        },
        {
            "name": "Sheila Nyambura",
            "email": "sheila.nyambura@demo.afyasmart.test",
            "role": "lab_technician",
            "job_title": "Laboratory Technician",
            "department": "Laboratory",
            "staff_number": "DEMO-LAB-002",
        },
        {
            "name": "Patrick Maina",
            "email": "patrick.maina@demo.afyasmart.test",
            "role": "pharmacist",
            "job_title": "Pharmacist",
            "department": "Pharmacy",
            "staff_number": "DEMO-PHA-001",
        },
        {
            "name": "Caroline Akinyi",
            "email": "caroline.akinyi@demo.afyasmart.test",
            "role": "pharmacist",
            "job_title": "Pharmacist",
            "department": "Pharmacy",
            "staff_number": "DEMO-PHA-002",
        },
    ]

    @staticmethod
    def _value(obj, key, default=None):
        if isinstance(obj, dict):
            return obj.get(key, default)
        return getattr(obj, key, default)

    @classmethod
    def _list_auth_users(cls, admin):
        response = admin.auth.admin.list_users(
            page=1,
            per_page=1000,
        )

        if isinstance(response, list):
            return response

        if isinstance(response, dict):
            return response.get("users", [])

        return getattr(response, "users", [])

    @classmethod
    def _find_auth_user(cls, users, email):
        for user in users:
            existing_email = cls._value(user, "email", "")

            if existing_email and existing_email.lower() == email.lower():
                return user

        return None

    @classmethod
    def _create_or_get_user(cls, admin, users, staff):
        email = staff["email"]
        existing = cls._find_auth_user(users, email)

        if existing:
            metadata = cls._value(existing, "user_metadata", {}) or {}

            if (
                metadata.get("demo_seed_key") != cls.SEED_MARKER
                or metadata.get("demo_hospital_id") != cls.HOSPITAL_ID
            ):
                raise ValueError(
                    f"The email {email} already belongs to an account "
                    "that is not managed by this demo seeder."
                )

            return (
                cls._value(existing, "id"),
                None,
                False,
            )

        password = secrets.token_urlsafe(32)

        response = admin.auth.admin.create_user({
            "email": email,
            "password": password,
            "email_confirm": True,
            "user_metadata": {
                "full_name": staff["name"],
                "account_type": "staff",
                "demo_seed_key": cls.SEED_MARKER,
                "demo_hospital_id": cls.HOSPITAL_ID,
            },
        })

        user = cls._value(response, "user", response)
        user_id = cls._value(user, "id")

        if not user_id:
            raise RuntimeError(
                f"Supabase did not return a user ID for {email}."
            )

        users.append(user)

        return user_id, password, True

    @classmethod
    def _find_membership(cls, admin, user_id, role_id):
        result = (
            admin.table("hospital_memberships")
            .select("id,membership_status")
            .eq("hospital_id", cls.HOSPITAL_ID)
            .eq("user_id", user_id)
            .eq("role_id", role_id)
            .limit(1)
            .execute()
        )

        return result.data[0] if result.data else None

    @classmethod
    def _ensure_membership(cls, admin, user_id, staff):
        role_id = cls.ROLE_IDS[staff["role"]]

        existing = cls._find_membership(
            admin,
            user_id,
            role_id,
        )

        if existing:
            return existing["id"], False

        now = datetime.now(timezone.utc).isoformat()

        is_initial_admin = staff.get("initial_admin", False)

        membership = {
            "hospital_id": cls.HOSPITAL_ID,
            "user_id": user_id,
            "role_id": role_id,
            "membership_status": (
                "active" if is_initial_admin else "pending"
            ),
            "is_primary": True,
        }

        if is_initial_admin:
            membership.update({
                "approved_by": cls.PLATFORM_ADMIN_ID,
                "approved_at": now,
                "joined_at": now,
            })

        result = (
            admin.table("hospital_memberships")
            .insert(membership)
            .execute()
        )

        if not result.data:
            raise RuntimeError(
                f"Could not create membership for {staff['name']}."
            )

        return result.data[0]["id"], True

    @classmethod
    def _ensure_staff_application(cls, admin, membership_id, staff):
        result = (
            admin.table("staff_applications")
            .select("id")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        if result.data:
            return False

        application = {
            "membership_id": membership_id,
            "requested_department": staff["department"],
            "application_status": "pending",
        }

        admin.table("staff_applications").insert(
            application
        ).execute()

        return True

    @classmethod
    def _ensure_staff_profile(cls, admin, membership_id, staff):
        result = (
            admin.table("staff_profiles")
            .select("id")
            .eq("membership_id", membership_id)
            .limit(1)
            .execute()
        )

        if result.data:
            return False

        profile = {
            "membership_id": membership_id,
            "staff_number": staff["staff_number"],
            "department": staff["department"],
            "job_title": staff["job_title"],
            "employment_status": "active",
        }

        admin.table("staff_profiles").insert(
            profile
        ).execute()

        return True

    @classmethod
    def seed_staff(cls):
        admin = get_supabase_admin()

        # Verify the existing Platform Admin profile before
        # using it as the approver for the initial hospital admins.
        platform_admin = (
            admin.table("profiles")
            .select("id")
            .eq("id", cls.PLATFORM_ADMIN_ID)
            .limit(1)
            .execute()
        )

        if not platform_admin.data:
            raise RuntimeError(
                "The existing Platform Admin profile could not be verified. "
                "No demo staff accounts were created."
            )

        # Confirm that the target hospital still exists.
        hospital = (
            admin.table("hospitals")
            .select("id")
            .eq("id", cls.HOSPITAL_ID)
            .limit(1)
            .execute()
        )

        if not hospital.data:
            raise RuntimeError(
                "Afya Smart Demo Hospital was not found."
            )

        users = cls._list_auth_users(admin)

        created_accounts = []
        existing_accounts = []
        credentials = []
        failures = []

        for staff in cls.STAFF:
            try:
                user_id, password, was_created = (
                    cls._create_or_get_user(
                        admin,
                        users,
                        staff,
                    )
                )

                membership_id, membership_created = (
                    cls._ensure_membership(
                        admin,
                        user_id,
                        staff,
                    )
                )

                if staff.get("initial_admin"):
                    profile_created = cls._ensure_staff_profile(
                        admin,
                        membership_id,
                        staff,
                    )
                    application_created = False
                else:
                    application_created = cls._ensure_staff_application(
                        admin,
                        membership_id,
                        staff,
                    )
                    profile_created = False

                account_result = {
                    "name": staff["name"],
                    "email": staff["email"],
                    "role": staff["role"],
                    "membership_status": (
                        "active"
                        if staff.get("initial_admin")
                        else "pending"
                    ),
                    "account_created": was_created,
                    "membership_created": membership_created,
                    "application_created": application_created,
                    "staff_profile_created": profile_created,
                }

                if was_created:
                    created_accounts.append(account_result)

                    credentials.append({
                        "name": staff["name"],
                        "email": staff["email"],
                        "temporary_password": password,
                    })
                else:
                    existing_accounts.append(account_result)

            except Exception as exc:
                failures.append({
                    "name": staff["name"],
                    "email": staff["email"],
                    "error": str(exc),
                })

        return {
            "success": len(failures) == 0,
            "hospital": "Afya Smart Demo Hospital",
            "total_staff": len(cls.STAFF),
            "new_accounts": len(created_accounts),
            "existing_accounts": len(existing_accounts),
            "failed_accounts": len(failures),
            "created_accounts": created_accounts,
            "existing_accounts_details": existing_accounts,
            "credentials": credentials,
            "failures": failures,
            "note": (
                "Passwords are returned only for newly created accounts. "
                "Save them securely. Existing account passwords cannot "
                "be retrieved by this seeder."
            ),
        }
