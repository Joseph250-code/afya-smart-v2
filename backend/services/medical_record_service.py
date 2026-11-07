
from datetime import date, datetime, timezone
from uuid import uuid4

from ..extensions import get_supabase_admin


class MedicalRecordService:

    VALID_TYPES = {
        "consultation",
        "follow_up",
        "emergency",
        "progress",
        "discharge"
    }

    EDITABLE_FIELDS = {
        "record_type",
        "chief_complaint",
        "symptoms",
        "examination_findings",
        "diagnosis",
        "assessment",
        "treatment_plan",
        "clinical_notes",
        "follow_up_date"
    }

    ADMIN_ROLE_CODES = {
        "hospital_admin",
        "hospital_administrator",
        "administrator",
        "admin"
    }

    @staticmethod
    def get_record_access_scope(hospital_id, user_id, memberships):
        """
        Doctors: only records assigned to their active membership.
        Patients: only their own records.
        Hospital admins: all records in their hospital.
        Other authorized staff: hospital-wide access, subject to permissions.
        """
        client = get_supabase_admin()

        active_memberships = [
            membership
            for membership in (memberships or [])
            if membership.get("hospital_id") == hospital_id
            and membership.get("membership_status") == "active"
        ]

        role_ids = list({
            membership.get("role_id")
            for membership in active_memberships
            if membership.get("role_id")
        })

        role_codes = {}

        if role_ids:
            role_response = (
                client.table("roles")
                .select("id, code")
                .in_("id", role_ids)
                .execute()
            )

            role_codes = {
                role["id"]: role.get("code")
                for role in (role_response.data or [])
            }

        membership_role_pairs = [
            (
                membership,
                role_codes.get(membership.get("role_id"))
            )
            for membership in active_memberships
        ]

        if any(
            role_code in MedicalRecordService.ADMIN_ROLE_CODES
            for _, role_code in membership_role_pairs
        ):
            return {
                "scope": "all",
                "patient_ids": [],
                "doctor_membership_ids": []
            }

        doctor_membership_ids = [
            membership["id"]
            for membership, role_code in membership_role_pairs
            if role_code == "doctor" and membership.get("id")
        ]

        if doctor_membership_ids:
            return {
                "scope": "doctor",
                "patient_ids": [],
                "doctor_membership_ids": doctor_membership_ids
            }

        is_patient = any(
            role_code == "patient"
            for _, role_code in membership_role_pairs
        )

        if is_patient:
            patient_response = (
                client.table("patients")
                .select("id")
                .eq("hospital_id", hospital_id)
                .eq("profile_id", user_id)
                .execute()
            )

            patient_ids = [
                patient["id"]
                for patient in (patient_response.data or [])
                if patient.get("id")
            ]

            return {
                "scope": "patient",
                "patient_ids": patient_ids,
                "doctor_membership_ids": []
            }

        return {
            "scope": "all",
            "patient_ids": [],
            "doctor_membership_ids": []
        }

    @staticmethod
    def record_is_in_scope(record, access_scope):
        if not record:
            return False

        scope = (access_scope or {}).get("scope", "all")

        if scope == "all":
            return True

        if scope == "doctor":
            return (
                record.get("doctor_membership_id")
                in (access_scope.get("doctor_membership_ids") or [])
            )

        if scope == "patient":
            return (
                record.get("patient_id")
                in (access_scope.get("patient_ids") or [])
            )

        return False

    @staticmethod
    def enrich_records(records):
        """
        Resolve patient, doctor and creator names for frontend display.
        """
        if not records:
            return []

        client = get_supabase_admin()

        patient_ids = list({
            record.get("patient_id")
            for record in records
            if record.get("patient_id")
        })

        doctor_membership_ids = list({
            record.get("doctor_membership_id")
            for record in records
            if record.get("doctor_membership_id")
        })

        creator_ids = list({
            record.get("created_by")
            for record in records
            if record.get("created_by")
        })

        patient_profiles = {}
        doctor_memberships = {}
        profile_names = {}

        if patient_ids:
            patient_response = (
                client.table("patients")
                .select("id, profile_id")
                .in_("id", patient_ids)
                .execute()
            )

            patient_profiles = {
                patient["id"]: patient.get("profile_id")
                for patient in (patient_response.data or [])
            }

        if doctor_membership_ids:
            membership_response = (
                client.table("hospital_memberships")
                .select("id, user_id")
                .in_("id", doctor_membership_ids)
                .execute()
            )

            doctor_memberships = {
                membership["id"]: membership.get("user_id")
                for membership in (membership_response.data or [])
            }

        profile_ids = list({
            profile_id
            for profile_id in (
                list(patient_profiles.values())
                + list(doctor_memberships.values())
                + creator_ids
            )
            if profile_id
        })

        if profile_ids:
            profile_response = (
                client.table("profiles")
                .select("id, full_name")
                .in_("id", profile_ids)
                .execute()
            )

            profile_names = {
                profile["id"]: profile.get("full_name")
                for profile in (profile_response.data or [])
            }

        enriched = []

        for original in records:
            record = dict(original)

            patient_id = record.get("patient_id")
            doctor_membership_id = record.get(
                "doctor_membership_id"
            )
            created_by = record.get("created_by")

            patient_profile_id = patient_profiles.get(patient_id)
            doctor_profile_id = doctor_memberships.get(
                doctor_membership_id
            )

            patient_name = (
                profile_names.get(patient_profile_id)
                if patient_profile_id
                else None
            )

            doctor_name = (
                profile_names.get(doctor_profile_id)
                if doctor_profile_id
                else None
            )

            created_by_name = (
                profile_names.get(created_by)
                if created_by
                else None
            )

            record["patient_name"] = patient_name or "Unknown patient"
            record["doctor_name"] = doctor_name or "Unknown doctor"
            record["created_by_name"] = (
                created_by_name or "Unknown user"
            )

            record["patient"] = {
                "id": patient_id,
                "full_name": patient_name
            }

            record["doctor"] = {
                "membership_id": doctor_membership_id,
                "full_name": doctor_name
            }

            record["treatment"] = record.get("treatment_plan")
            record["recorded_by"] = (
                doctor_name or created_by_name or "Unknown user"
            )

            enriched.append(record)

        return enriched

    @staticmethod
    def get_record(record_id, hospital_id):
        response = (
            get_supabase_admin()
            .table("medical_records")
            .select("*")
            .eq("id", record_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            return None

        records = MedicalRecordService.enrich_records(
            response.data
        )

        return records[0] if records else None

    @staticmethod
    def list_records(
        hospital_id,
        patient_id=None,
        doctor_membership_id=None,
        record_type=None,
        record_status=None,
        limit=50,
        offset=0,
        patient_ids=None,
        doctor_membership_ids=None
    ):
        query = (
            get_supabase_admin()
            .table("medical_records")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if patient_ids is not None:
            if not patient_ids:
                return []

            query = query.in_("patient_id", patient_ids)

        if doctor_membership_id:
            query = query.eq(
                "doctor_membership_id",
                doctor_membership_id
            )

        if doctor_membership_ids is not None:
            if not doctor_membership_ids:
                return []

            query = query.in_(
                "doctor_membership_id",
                doctor_membership_ids
            )

        if record_type:
            if record_type not in MedicalRecordService.VALID_TYPES:
                raise ValueError("Invalid medical record type")

            query = query.eq("record_type", record_type)

        if record_status:
            if record_status not in {"draft", "finalized"}:
                raise ValueError("Invalid medical record status")

            query = query.eq("record_status", record_status)

        response = query.execute()

        return MedicalRecordService.enrich_records(
            response.data or []
        )

    @staticmethod
    def validate_patient(patient_id, hospital_id):
        response = (
            get_supabase_admin()
            .table("patients")
            .select("id, patient_status")
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Patient does not belong to this hospital"
            )

        if response.data[0]["patient_status"] != "active":
            raise ValueError(
                "A medical record cannot be created for an inactive patient"
            )

    @staticmethod
    def validate_doctor(doctor_membership_id, hospital_id):
        client = get_supabase_admin()

        membership_response = (
            client.table("hospital_memberships")
            .select("id, hospital_id, role_id, membership_status")
            .eq("id", doctor_membership_id)
            .eq("hospital_id", hospital_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        if not membership_response.data:
            raise ValueError(
                "Doctor does not have an active membership at this hospital"
            )

        membership = membership_response.data[0]

        role_response = (
            client.table("roles")
            .select("code, role_scope")
            .eq("id", membership["role_id"])
            .limit(1)
            .execute()
        )

        if not role_response.data:
            raise ValueError("Doctor role could not be verified")

        role = role_response.data[0]

        if (
            role["code"] != "doctor"
            or role["role_scope"] != "hospital"
        ):
            raise ValueError(
                "Only an authorised hospital doctor can create this medical record"
            )

    @staticmethod
    def validate_appointment(
        appointment_id,
        patient_id,
        doctor_membership_id,
        hospital_id
    ):
        if not appointment_id:
            return

        response = (
            get_supabase_admin()
            .table("appointments")
            .select(
                "id, hospital_id, patient_id, doctor_membership_id, status"
            )
            .eq("id", appointment_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Appointment does not belong to this hospital"
            )

        appointment = response.data[0]

        if appointment["patient_id"] != patient_id:
            raise ValueError(
                "Appointment belongs to a different patient"
            )

        if appointment["doctor_membership_id"] != doctor_membership_id:
            raise ValueError(
                "Appointment is assigned to a different doctor"
            )

        if appointment["status"] in {"cancelled", "no_show"}:
            raise ValueError(
                "A medical record cannot be created for a cancelled or missed appointment"
            )

    @staticmethod
    def create_record(
        hospital_id,
        patient_id,
        doctor_membership_id,
        created_by,
        appointment_id=None,
        record_type="consultation",
        chief_complaint=None,
        symptoms=None,
        examination_findings=None,
        diagnosis=None,
        assessment=None,
        treatment_plan=None,
        clinical_notes=None,
        follow_up_date=None
    ):
        if record_type not in MedicalRecordService.VALID_TYPES:
            raise ValueError("Invalid medical record type")

        if follow_up_date:
            try:
                parsed_date = date.fromisoformat(
                    str(follow_up_date)
                )
                follow_up_date = parsed_date.isoformat()
            except ValueError:
                raise ValueError(
                    "Follow-up date must use YYYY-MM-DD"
                )

        MedicalRecordService.validate_patient(
            patient_id,
            hospital_id
        )

        MedicalRecordService.validate_doctor(
            doctor_membership_id,
            hospital_id
        )

        MedicalRecordService.validate_appointment(
            appointment_id,
            patient_id,
            doctor_membership_id,
            hospital_id
        )

        record_number = (
            "MR-"
            + datetime.now().strftime("%Y%m%d")
            + "-"
            + uuid4().hex[:8].upper()
        )

        data = {
            "hospital_id": hospital_id,
            "patient_id": patient_id,
            "appointment_id": appointment_id,
            "doctor_membership_id": doctor_membership_id,
            "record_number": record_number,
            "record_type": record_type,
            "chief_complaint": chief_complaint,
            "symptoms": symptoms,
            "examination_findings": examination_findings,
            "diagnosis": diagnosis,
            "assessment": assessment,
            "treatment_plan": treatment_plan,
            "clinical_notes": clinical_notes,
            "follow_up_date": follow_up_date,
            "record_status": "draft",
            "created_by": created_by
        }

        response = (
            get_supabase_admin()
            .table("medical_records")
            .insert(data)
            .execute()
        )

        if not response.data:
            return None

        records = MedicalRecordService.enrich_records(
            response.data
        )

        return records[0] if records else None

    @staticmethod
    def update_record(
        record_id,
        hospital_id,
        updated_by,
        updates
    ):
        if not updates:
            raise ValueError(
                "No medical record changes were provided"
            )

        invalid_fields = (
            set(updates)
            - MedicalRecordService.EDITABLE_FIELDS
        )

        if invalid_fields:
            raise ValueError(
                "Unsupported fields: "
                + ", ".join(sorted(invalid_fields))
            )

        if "record_type" in updates:
            if (
                updates["record_type"]
                not in MedicalRecordService.VALID_TYPES
            ):
                raise ValueError("Invalid medical record type")

        if "follow_up_date" in updates and updates["follow_up_date"]:
            try:
                updates["follow_up_date"] = date.fromisoformat(
                    str(updates["follow_up_date"])
                ).isoformat()
            except ValueError:
                raise ValueError(
                    "Follow-up date must use YYYY-MM-DD"
                )

        record = MedicalRecordService.get_record(
            record_id,
            hospital_id
        )

        if not record:
            raise ValueError("Medical record not found")

        if record["record_status"] != "draft":
            raise ValueError(
                "Finalized medical records cannot be edited"
            )

        update_data = dict(updates)
        update_data["updated_by"] = updated_by
        update_data["updated_at"] = datetime.now(
            timezone.utc
        ).isoformat()

        response = (
            get_supabase_admin()
            .table("medical_records")
            .update(update_data)
            .eq("id", record_id)
            .eq("hospital_id", hospital_id)
            .eq("record_status", "draft")
            .execute()
        )

        if not response.data:
            return None

        records = MedicalRecordService.enrich_records(
            response.data
        )

        return records[0] if records else None

    @staticmethod
    def finalize_record(record_id, hospital_id):
        record = MedicalRecordService.get_record(
            record_id,
            hospital_id
        )

        if not record:
            raise ValueError("Medical record not found")

        if record["record_status"] != "draft":
            raise ValueError(
                "Medical record is already finalized"
            )

        if not record.get("assessment"):
            raise ValueError(
                "An assessment is required before finalizing the record"
            )

        if not record.get("treatment_plan"):
            raise ValueError(
                "A treatment plan is required before finalizing the record"
            )

        response = (
            get_supabase_admin()
            .table("medical_records")
            .update({
                "record_status": "finalized",
                "finalized_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", record_id)
            .eq("hospital_id", hospital_id)
            .eq("record_status", "draft")
            .execute()
        )

        if not response.data:
            return None

        records = MedicalRecordService.enrich_records(
            response.data
        )

        return records[0] if records else None
