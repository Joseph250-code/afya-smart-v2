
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

        return response.data[0] if response.data else None

    @staticmethod
    def list_records(
        hospital_id,
        patient_id=None,
        doctor_membership_id=None,
        record_type=None,
        record_status=None,
        limit=50,
        offset=0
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

        if doctor_membership_id:
            query = query.eq(
                "doctor_membership_id",
                doctor_membership_id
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

        return response.data or []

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
            client
            .table("hospital_memberships")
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
            client
            .table("roles")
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

        return response.data[0] if response.data else None

    @staticmethod
    def update_record(
        record_id,
        hospital_id,
        updated_by,
        updates
    ):
        if not updates:
            raise ValueError("No medical record changes were provided")

        invalid_fields = set(updates) - MedicalRecordService.EDITABLE_FIELDS

        if invalid_fields:
            raise ValueError(
                "Unsupported fields: "
                + ", ".join(sorted(invalid_fields))
            )

        if "record_type" in updates:
            if updates["record_type"] not in MedicalRecordService.VALID_TYPES:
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

        updates["updated_by"] = updated_by
        updates["updated_at"] = datetime.now(
            timezone.utc
        ).isoformat()

        response = (
            get_supabase_admin()
            .table("medical_records")
            .update(updates)
            .eq("id", record_id)
            .eq("hospital_id", hospital_id)
            .eq("record_status", "draft")
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def finalize_record(record_id, hospital_id):
        record = MedicalRecordService.get_record(
            record_id,
            hospital_id
        )

        if not record:
            raise ValueError("Medical record not found")

        if record["record_status"] != "draft":
            raise ValueError("Medical record is already finalized")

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

        return response.data[0] if response.data else None

