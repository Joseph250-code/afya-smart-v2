
import secrets
from datetime import date, datetime, timedelta, timezone

from flask import current_app

from ..extensions import get_supabase_admin


class DemoPatientSeedService:
    HOSPITAL_ID = "fc037417-2a6e-4429-9364-ca3729d5cb05"
    PLATFORM_ADMIN_ID = "16d98d51-27f9-400a-a372-78d606b7f97a"
    SEED_KEY = "AFYA-DEMO-PATIENTS-2026-01"

    PATIENT_ROLE_ID = "cd7238ab-db6c-4e3b-b2ce-4011b9b60e62"

    PATIENTS = [
        {
            "name": "James Kariuki",
            "email": "james.kariuki@patients.demo.afyasmart.test",
            "phone": "0701000001",
            "dob": "1985-04-12",
            "gender": "male",
            "condition": "Hypertension",
            "notes": "Routine blood pressure monitoring.",
        },
        {
            "name": "Mary Wanjiru",
            "email": "mary.wanjiru@patients.demo.afyasmart.test",
            "phone": "0701000002",
            "dob": "1992-08-21",
            "gender": "female",
            "condition": "Iron deficiency anaemia",
            "notes": "Requires follow-up blood count.",
        },
        {
            "name": "Peter Mwangi",
            "email": "peter.mwangi@patients.demo.afyasmart.test",
            "phone": "0701000003",
            "dob": "1978-02-17",
            "gender": "male",
            "condition": "Type 2 diabetes",
            "notes": "Routine glucose monitoring.",
        },
        {
            "name": "Grace Akinyi",
            "email": "grace.akinyi@patients.demo.afyasmart.test",
            "phone": "0701000004",
            "dob": "2001-11-03",
            "gender": "female",
            "condition": "Asthma",
            "notes": "History of mild intermittent asthma.",
        },
        {
            "name": "Daniel Otieno",
            "email": "daniel.otieno@patients.demo.afyasmart.test",
            "phone": "0701000005",
            "dob": "1965-06-25",
            "gender": "male",
            "condition": "Osteoarthritis",
            "notes": "Reports occasional knee pain.",
        },
        {
            "name": "Esther Njeri",
            "email": "esther.njeri@patients.demo.afyasmart.test",
            "phone": "0701000006",
            "dob": "1998-01-19",
            "gender": "female",
            "condition": "Migraine",
            "notes": "Recurrent headaches.",
        },
        {
            "name": "Samuel Kiptoo",
            "email": "samuel.kiptoo@patients.demo.afyasmart.test",
            "phone": "0701000007",
            "dob": "1989-09-14",
            "gender": "male",
            "condition": "Gastro-oesophageal reflux",
            "notes": "Reports occasional heartburn.",
        },
        {
            "name": "Lucy Wairimu",
            "email": "lucy.wairimu@patients.demo.afyasmart.test",
            "phone": "0701000008",
            "dob": "2003-03-08",
            "gender": "female",
            "condition": "Allergic rhinitis",
            "notes": "Seasonal allergy symptoms.",
        },
        {
            "name": "Brian Musyoka",
            "email": "brian.musyoka@patients.demo.afyasmart.test",
            "phone": "0701000009",
            "dob": "1972-12-30",
            "gender": "male",
            "condition": "Hyperlipidaemia",
            "notes": "Requires routine lipid monitoring.",
        },
        {
            "name": "Faith Chebet",
            "email": "faith.chebet@patients.demo.afyasmart.test",
            "phone": "0701000010",
            "dob": "1995-05-16",
            "gender": "female",
            "condition": "Hypothyroidism",
            "notes": "Requires thyroid function monitoring.",
        },
        {
            "name": "Kevin Ouma",
            "email": "kevin.ouma@patients.demo.afyasmart.test",
            "phone": "0701000011",
            "dob": "1982-07-11",
            "gender": "male",
            "condition": "Lower back pain",
            "notes": "Reports intermittent lower back discomfort.",
        },
        {
            "name": "Alice Muthoni",
            "email": "alice.muthoni@patients.demo.afyasmart.test",
            "phone": "0701000012",
            "dob": "1990-10-05",
            "gender": "female",
            "condition": "Polycystic ovary syndrome",
            "notes": "Requires outpatient follow-up.",
        },
        {
            "name": "Joseph Maina",
            "email": "joseph.maina@patients.demo.afyasmart.test",
            "phone": "0701000013",
            "dob": "1958-03-22",
            "gender": "male",
            "condition": "Hypertension",
            "notes": "Older adult requiring regular blood pressure monitoring.",
        },
        {
            "name": "Mercy Atieno",
            "email": "mercy.atieno@patients.demo.afyasmart.test",
            "phone": "0701000014",
            "dob": "1987-12-09",
            "gender": "female",
            "condition": "Peptic ulcer disease",
            "notes": "Requires clinical review and follow-up.",
        },
        {
            "name": "Patrick Njoroge",
            "email": "patrick.njoroge@patients.demo.afyasmart.test",
            "phone": "0701000015",
            "dob": "1975-08-01",
            "gender": "male",
            "condition": "Type 2 diabetes",
            "notes": "Routine diabetes follow-up.",
        },
        {
            "name": "Sheila Nyambura",
            "email": "sheila.nyambura@patients.demo.afyasmart.test",
            "phone": "0701000016",
            "dob": "2000-02-28",
            "gender": "female",
            "condition": "Iron deficiency anaemia",
            "notes": "Requires follow-up assessment.",
        },
        {
            "name": "Dennis Ochieng",
            "email": "dennis.ochieng@patients.demo.afyasmart.test",
            "phone": "0701000017",
            "dob": "1960-11-13",
            "gender": "male",
            "condition": "Osteoarthritis",
            "notes": "Requires mobility and pain assessment.",
        },
        {
            "name": "Caroline Akinyi",
            "email": "caroline.akinyi@patients.demo.afyasmart.test",
            "phone": "0701000018",
            "dob": "1997-06-18",
            "gender": "female",
            "condition": "Asthma",
            "notes": "Requires respiratory assessment.",
        },
        {
            "name": "Martin Kiplagat",
            "email": "martin.kiplagat@patients.demo.afyasmart.test",
            "phone": "0701000019",
            "dob": "1984-01-27",
            "gender": "male",
            "condition": "Gastro-oesophageal reflux",
            "notes": "Requires outpatient review.",
        },
        {
            "name": "Rose Wanjiku",
            "email": "rose.wanjiku@patients.demo.afyasmart.test",
            "phone": "0701000020",
            "dob": "1993-04-07",
            "gender": "female",
            "condition": "Migraine",
            "notes": "Recurrent headaches requiring assessment.",
        },
    ]

    CONTACT_NAMES = [
        ("John Kamau", "Spouse"),
        ("Mary Njeri", "Sibling"),
        ("Peter Mwangi", "Parent"),
    ]

    @classmethod
    def _get_client(cls):
        return get_supabase_admin()

    @classmethod
    def _get_auth_user(cls, email):
        client = cls._get_client()
        response = client.auth.admin.list_users()

        users = getattr(response, "users", response)
        for user in users:
            if getattr(user, "email", "").lower() == email.lower():
                metadata = getattr(user, "user_metadata", {}) or {}

                if metadata.get("demo_seed_key") != cls.SEED_KEY:
                    raise RuntimeError(
                        f"Email {email} belongs to an unrelated account."
                    )

                return user

        return None

    @classmethod
    def _create_auth_user(cls, patient):
        client = cls._get_client()

        existing = cls._get_auth_user(patient["email"])
        if existing:
            return str(existing.id), False

        temporary_password = secrets.token_urlsafe(32)

        response = client.auth.admin.create_user({
            "email": patient["email"],
            "password": temporary_password,
            "email_confirm": True,
            "user_metadata": {
                "full_name": patient["name"],
                "account_type": "patient",
                "demo_seed_key": cls.SEED_KEY,
                "demo_hospital_id": cls.HOSPITAL_ID,
            },
        })

        user = getattr(response, "user", None)
        if not user:
            raise RuntimeError(
                f"Could not create authentication account for {patient['email']}."
            )

        return str(user.id), True

    @classmethod
    def _ensure_profile(cls, user_id, patient):
        client = cls._get_client()

        existing = (
            client.table("profiles")
            .select("id")
            .eq("id", user_id)
            .maybe_single()
            .execute()
        )

        if not existing.data:
            raise RuntimeError(
                f"Profile trigger did not create profile for {patient['email']}."
            )

        client.table("profiles").update({
            "full_name": patient["name"],
            "phone": patient["phone"],
            "date_of_birth": patient["dob"],
            "gender": patient["gender"],
            "account_status": "active",
        }).eq("id", user_id).execute()

    @classmethod
    def _ensure_patient(cls, user_id, index, patient):
        client = cls._get_client()

        existing = (
            client.table("patients")
            .select("id, patient_number")
            .eq("hospital_id", cls.HOSPITAL_ID)
            .eq("profile_id", user_id)
            .maybe_single()
            .execute()
        )

        if existing.data:
            return existing.data["id"], False

        patient_number = f"AFY-PAT-{index:04d}"

        result = client.table("patients").insert({
            "hospital_id": cls.HOSPITAL_ID,
            "profile_id": user_id,
            "patient_number": patient_number,
            "registration_date": date.today().isoformat(),
            "patient_status": "active",
            "notes": patient["notes"],
            "created_by": cls.PLATFORM_ADMIN_ID,
        }).execute()

        if not result.data:
            raise RuntimeError(
                f"Patient registration failed for {patient['email']}."
            )

        return result.data[0]["id"], True

    @classmethod
    def _ensure_membership(cls, user_id):
        client = cls._get_client()

        existing = (
            client.table("hospital_memberships")
            .select("id, membership_status, role_id")
            .eq("hospital_id", cls.HOSPITAL_ID)
            .eq("user_id", user_id)
            .eq("role_id", cls.PATIENT_ROLE_ID)
            .maybe_single()
            .execute()
        )

        if existing.data:
            return False

        now = datetime.now(timezone.utc).isoformat()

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
    def _ensure_emergency_contacts(cls, patient_id):
        client = cls._get_client()

        existing = (
            client.table("patient_emergency_contacts")
            .select("id")
            .eq("patient_id", patient_id)
            .execute()
        )

        if existing.data and len(existing.data) >= 3:
            return 0

        contacts = [
            {
                "patient_id": patient_id,
                "contact_name": name,
                "relationship": relationship,
                "phone": f"07120000{patient_index:02d}{priority}",
                "email": None,
                "priority": priority,
                "notes": "Fictional demonstration emergency contact.",
            }
            for patient_index, (name, relationship) in enumerate(
                cls.CONTACT_NAMES, start=1
            )
            for priority in [1]
        ]

        # Replace the placeholder contact phone numbers with deterministic,
        # unique demo numbers based on the patient UUID.
        for priority, contact in enumerate(contacts, start=1):
            contact["phone"] = (
                f"0712{str(patient_id).replace('-', '')[:6]}{priority}"
            )[:12]
            contact["priority"] = priority

        if existing.data:
            return 0

        client.table("patient_emergency_contacts").insert(contacts).execute()
        return len(contacts)

    @classmethod
    def seed_patients(cls):
        client = cls._get_client()

        hospital = (
            client.table("hospitals")
            .select("id, name")
            .eq("id", cls.HOSPITAL_ID)
            .maybe_single()
            .execute()
        )

        if not hospital.data:
            raise RuntimeError("Demo hospital was not found.")

        role = (
            client.table("roles")
            .select("id")
            .eq("id", cls.PATIENT_ROLE_ID)
            .maybe_single()
            .execute()
        )

        if not role.data:
            raise RuntimeError("Patient role was not found.")

        summary = {
            "total_patients": len(cls.PATIENTS),
            "created_accounts": 0,
            "reused_accounts": 0,
            "created_patient_records": 0,
            "created_memberships": 0,
            "created_emergency_contacts": 0,
        }

        for index, patient in enumerate(cls.PATIENTS, start=1):
            current_app.logger.info(
                "Seeding demo patient %s of %s",
                index,
                len(cls.PATIENTS),
            )

            user_id, created = cls._create_auth_user(patient)

            if created:
                summary["created_accounts"] += 1
            else:
                summary["reused_accounts"] += 1

            cls._ensure_profile(user_id, patient)

            patient_id, patient_created = cls._ensure_patient(
                user_id,
                index,
                patient,
            )

            if patient_created:
                summary["created_patient_records"] += 1

            if cls._ensure_membership(user_id):
                summary["created_memberships"] += 1

            summary["created_emergency_contacts"] += (
                cls._ensure_emergency_contacts(patient_id)
            )

        return {
            "hospital": hospital.data,
            "summary": summary,
            "message": "Demo patient seeding completed successfully.",
        }
