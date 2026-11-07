
import secrets
from datetime import date, datetime, timezone

from ..extensions import get_supabase_admin


class DemoPatientSeedService:
    HOSPITAL_ID = "fc037417-2a6e-4429-9364-ca3729d5cb05"
    PLATFORM_ADMIN_ID = "16d98d51-27f9-400a-a372-78d606b7f97a"
    PATIENT_ROLE_ID = "cd7238ab-db6c-4e3b-b2ce-4011b9b60e62"

    SEED_KEY = "AFYA-DEMO-PATIENTS-2026-01"

    PATIENTS = [
        ("James Kariuki", "james.kariuki@patients.demo.afyasmart.test", "0701000001", "1985-04-12", "male", "Hypertension"),
        ("Mary Wanjiru", "mary.wanjiru@patients.demo.afyasmart.test", "0701000002", "1992-08-21", "female", "Iron deficiency anaemia"),
        ("Peter Mwangi", "peter.mwangi@patients.demo.afyasmart.test", "0701000003", "1978-02-17", "male", "Type 2 diabetes"),
        ("Grace Akinyi", "grace.akinyi@patients.demo.afyasmart.test", "0701000004", "2001-11-03", "female", "Asthma"),
        ("Daniel Otieno", "daniel.otieno@patients.demo.afyasmart.test", "0701000005", "1965-06-25", "male", "Osteoarthritis"),
        ("Esther Njeri", "esther.njeri@patients.demo.afyasmart.test", "0701000006", "1998-01-19", "female", "Migraine"),
        ("Samuel Kiptoo", "samuel.kiptoo@patients.demo.afyasmart.test", "0701000007", "1989-09-14", "male", "Gastro-oesophageal reflux"),
        ("Lucy Wairimu", "lucy.wairimu@patients.demo.afyasmart.test", "0701000008", "2003-03-08", "female", "Allergic rhinitis"),
        ("Brian Musyoka", "brian.musyoka@patients.demo.afyasmart.test", "0701000009", "1972-12-30", "male", "Hyperlipidaemia"),
        ("Faith Chebet", "faith.chebet@patients.demo.afyasmart.test", "0701000010", "1995-05-16", "female", "Hypothyroidism"),
        ("Kevin Ouma", "kevin.ouma@patients.demo.afyasmart.test", "0701000011", "1982-07-11", "male", "Lower back pain"),
        ("Alice Muthoni", "alice.muthoni@patients.demo.afyasmart.test", "0701000012", "1990-10-05", "female", "PCOS"),
        ("Joseph Maina", "joseph.maina@patients.demo.afyasmart.test", "0701000013", "1958-03-22", "male", "Hypertension"),
        ("Mercy Atieno", "mercy.atieno@patients.demo.afyasmart.test", "0701000014", "1987-12-09", "female", "Peptic ulcer disease"),
        ("Patrick Njoroge", "patrick.njoroge@patients.demo.afyasmart.test", "0701000015", "1975-08-01", "male", "Type 2 diabetes"),
        ("Sheila Nyambura", "sheila.nyambura@patients.demo.afyasmart.test", "0701000016", "2000-02-28", "female", "Iron deficiency anaemia"),
        ("Dennis Ochieng", "dennis.ochieng@patients.demo.afyasmart.test", "0701000017", "1960-11-13", "male", "Osteoarthritis"),
        ("Caroline Akinyi", "caroline.akinyi@patients.demo.afyasmart.test", "0701000018", "1997-06-18", "female", "Asthma"),
        ("Martin Kiplagat", "martin.kiplagat@patients.demo.afyasmart.test", "0701000019", "1984-01-27", "male", "Gastro-oesophageal reflux"),
        ("Rose Wanjiku", "rose.wanjiku@patients.demo.afyasmart.test", "0701000020", "1993-04-07", "female", "Migraine"),
    ]

    CONTACT_NAMES = [
        "John Kamau",
        "Mary Njeri",
        "Peter Mwangi",
        "Anne Wambui",
        "David Kiptoo",
        "Grace Achieng",
        "Michael Otieno",
        "Jane Wairimu",
        "Paul Mutua",
        "Sarah Chebet",
        "George Maina",
        "Lucy Atieno",
        "Daniel Karanja",
        "Ruth Muthoni",
        "Samuel Ouma",
        "Esther Wanjiku",
        "Brian Njoroge",
        "Faith Akinyi",
        "Joseph Kiptoo",
        "Mercy Wambui",
    ]

    RELATIONSHIPS = ["Spouse", "Sibling", "Parent"]

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _data(response):
        return getattr(response, "data", None) or []

    @classmethod
    def _find_auth_user(cls, client, email):
        page = 1
        per_page = 100

        while True:
            response = client.auth.admin.list_users(
                page=page,
                per_page=per_page,
            )

            users = getattr(response, "users", response) or []

            for user in users:
                user_email = (
                    getattr(user, "email", "") or ""
                ).lower()

                if user_email == email.lower():
                    metadata = (
                        getattr(user, "user_metadata", {}) or {}
                    )

                    if metadata.get("demo_seed_key") != cls.SEED_KEY:
                        raise ValueError(
                            f"The email {email} already belongs to an "
                            "account that was not created by the demo "
                            "patient seeder."
                        )

                    return user

            if len(users) < per_page:
                return None

            page += 1

    @classmethod
    def _get_or_create_auth_user(cls, client, patient):
        full_name, email, _, _, _, _ = patient

        existing = cls._find_auth_user(client, email)

        if existing:
            return str(existing.id), False

        temporary_password = secrets.token_urlsafe(32)

        response = client.auth.admin.create_user({
            "email": email,
            "password": temporary_password,
            "email_confirm": True,
            "user_metadata": {
                "full_name": full_name,
                "account_type": "patient",
                "demo_seed_key": cls.SEED_KEY,
                "hospital_id": cls.HOSPITAL_ID,
            },
        })

        # Supabase SDK 2.34.1 returns a User object directly.
        # The fallback also supports response wrappers containing .user.
        user = getattr(response, "user", None) or response

        if not getattr(user, "id", None):
            raise RuntimeError(
                f"Supabase did not return the new account ID for {email}."
            )

        return str(user.id), True

    @classmethod
    def _ensure_profile(cls, client, user_id, patient):
        full_name, _, phone, dob, gender, _ = patient

        profile_data = {
            "id": user_id,
            "full_name": full_name,
            "phone": phone,
            "date_of_birth": dob,
            "gender": gender,
            "account_status": "active",
        }

        client.table("profiles").upsert(
            profile_data,
            on_conflict="id",
        ).execute()

    @classmethod
    def _ensure_patient(cls, client, user_id, patient, index):
        existing = cls._data(
            client.table("patients")
            .select("id, patient_number")
            .eq("hospital_id", cls.HOSPITAL_ID)
            .eq("profile_id", user_id)
            .limit(1)
            .execute()
        )

        if existing:
            return existing[0]["id"], False

        patient_number = f"AFY-PAT-{index:04d}"

        result = client.table("patients").insert({
            "hospital_id": cls.HOSPITAL_ID,
            "profile_id": user_id,
            "patient_number": patient_number,
            "registration_date": date.today().isoformat(),
            "patient_status": "active",
            "notes": patient[5],
            "created_by": cls.PLATFORM_ADMIN_ID,
        }).execute()

        rows = cls._data(result)

        if not rows:
            raise RuntimeError(
                f"Could not register patient {patient[0]}."
            )

        return rows[0]["id"], True

    @classmethod
    def _ensure_membership(cls, client, user_id):
        existing = cls._data(
            client.table("hospital_memberships")
            .select("id, role_id, membership_status")
            .eq("hospital_id", cls.HOSPITAL_ID)
            .eq("user_id", user_id)
            .limit(1)
            .execute()
        )

        now = cls._now()

        if existing:
            membership = existing[0]

            if membership["role_id"] != cls.PATIENT_ROLE_ID:
                raise ValueError(
                    "A demo patient account already has a different "
                    "hospital role. Manual review is required."
                )

            if membership["membership_status"] != "active":
                client.table("hospital_memberships").update({
                    "membership_status": "active",
                    "is_primary": True,
                    "approved_by": cls.PLATFORM_ADMIN_ID,
                    "approved_at": now,
                    "joined_at": now,
                }).eq("id", membership["id"]).execute()

            return False

        client.table("hospital_memberships").insert({
            "hospital_id": cls.HOSPITAL_ID,
            "user_id": user_id,
            "role_id": cls.PATIENT_ROLE_ID,
            "membership_status": "active",
            "is_primary": True,
            "approved_by": cls.PLATFORM_ADMIN_ID,
            "approved_at": now,
            "joined_at": now,
        }).execute()

        return True

    @classmethod
    def _ensure_emergency_contacts(
        cls,
        client,
        patient_id,
        patient_index,
    ):
        existing = cls._data(
            client.table("patient_emergency_contacts")
            .select("priority")
            .eq("patient_id", patient_id)
            .execute()
        )

        existing_priorities = {
            row["priority"] for row in existing
        }

        contacts_to_insert = []

        for priority in range(1, 4):
            if priority in existing_priorities:
                continue

            name_index = (
                patient_index + priority - 2
            ) % len(cls.CONTACT_NAMES)

            contact_name = cls.CONTACT_NAMES[name_index]

            # Fictional demo-only number. Never use to contact anyone.
            phone = f"070000{patient_index:02d}{priority:02d}"

            contacts_to_insert.append({
                "patient_id": patient_id,
                "contact_name": contact_name,
                "relationship": cls.RELATIONSHIPS[priority - 1],
                "phone": phone,
                "priority": priority,
                "notes": (
                    "Fictional demonstration contact. Do not call."
                ),
            })

        if contacts_to_insert:
            client.table("patient_emergency_contacts").insert(
                contacts_to_insert
            ).execute()

        return len(contacts_to_insert)

    @classmethod
    def seed_patients(cls):
        client = get_supabase_admin()

        hospital = cls._data(
            client.table("hospitals")
            .select("id")
            .eq("id", cls.HOSPITAL_ID)
            .limit(1)
            .execute()
        )

        if not hospital:
            raise ValueError(
                "The Afya Smart Demo Hospital was not found."
            )

        role = cls._data(
            client.table("roles")
            .select("id")
            .eq("id", cls.PATIENT_ROLE_ID)
            .limit(1)
            .execute()
        )

        if not role:
            raise ValueError("The patient role was not found.")

        admin_profile = cls._data(
            client.table("profiles")
            .select("id")
            .eq("id", cls.PLATFORM_ADMIN_ID)
            .limit(1)
            .execute()
        )

        if not admin_profile:
            raise ValueError(
                "The Platform Administrator profile was not found."
            )

        summary = {
            "total_patients": len(cls.PATIENTS),
            "created_accounts": 0,
            "reused_accounts": 0,
            "created_patient_records": 0,
            "reused_patient_records": 0,
            "created_memberships": 0,
            "created_emergency_contacts": 0,
            "hospital": {
                "id": cls.HOSPITAL_ID,
                "name": "Afya Smart Demo Hospital",
            },
        }

        for index, patient in enumerate(cls.PATIENTS, start=1):
            user_id, account_created = (
                cls._get_or_create_auth_user(client, patient)
            )

            if account_created:
                summary["created_accounts"] += 1
            else:
                summary["reused_accounts"] += 1

            cls._ensure_profile(client, user_id, patient)

            patient_id, patient_created = cls._ensure_patient(
                client,
                user_id,
                patient,
                index,
            )

            if patient_created:
                summary["created_patient_records"] += 1
            else:
                summary["reused_patient_records"] += 1

            if cls._ensure_membership(client, user_id):
                summary["created_memberships"] += 1

            summary["created_emergency_contacts"] += (
                cls._ensure_emergency_contacts(
                    client,
                    patient_id,
                    index,
                )
            )

        return summary
