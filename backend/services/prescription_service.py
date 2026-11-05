
from datetime import date, datetime, timezone
from uuid import uuid4

from ..extensions import get_supabase_admin


class PrescriptionService:

    VALID_ROUTES = {
        "oral",
        "topical",
        "intravenous",
        "intramuscular",
        "subcutaneous",
        "inhalation",
        "ophthalmic",
        "otic",
        "rectal",
        "other"
    }

    @staticmethod
    def get_prescription(prescription_id, hospital_id):
        client = get_supabase_admin()

        response = (
            client
            .table("prescriptions")
            .select("*")
            .eq("id", prescription_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            return None

        prescription = response.data[0]

        items_response = (
            client
            .table("prescription_items")
            .select("*")
            .eq("prescription_id", prescription_id)
            .order("created_at")
            .execute()
        )

        prescription["items"] = items_response.data or []

        return prescription

    @staticmethod
    def list_prescriptions(
        hospital_id,
        patient_id=None,
        prescription_status=None,
        limit=50,
        offset=0
    ):
        query = (
            get_supabase_admin()
            .table("prescriptions")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if prescription_status:
            if prescription_status not in {
                "draft",
                "issued",
                "cancelled"
            }:
                raise ValueError("Invalid prescription status")

            query = query.eq(
                "prescription_status",
                prescription_status
            )

        response = query.execute()

        return response.data or []

    @staticmethod
    def validate_doctor(doctor_membership_id, hospital_id):
        client = get_supabase_admin()

        membership_response = (
            client
            .table("hospital_memberships")
            .select("id, role_id")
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

        role_response = (
            client
            .table("roles")
            .select("code, role_scope")
            .eq("id", membership_response.data[0]["role_id"])
            .limit(1)
            .execute()
        )

        if not role_response.data:
            raise ValueError("Doctor role could not be verified")

        role = role_response.data[0]

        if role["code"] != "doctor" or role["role_scope"] != "hospital":
            raise ValueError(
                "Only an authorised hospital doctor can create prescriptions"
            )

    @staticmethod
    def validate_medical_record(
        medical_record_id,
        patient_id,
        doctor_membership_id,
        hospital_id
    ):
        response = (
            get_supabase_admin()
            .table("medical_records")
            .select(
                "id, patient_id, doctor_membership_id, record_status"
            )
            .eq("id", medical_record_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Medical record does not belong to this hospital"
            )

        record = response.data[0]

        if record["patient_id"] != patient_id:
            raise ValueError(
                "Medical record belongs to a different patient"
            )

        if record["doctor_membership_id"] != doctor_membership_id:
            raise ValueError(
                "Medical record belongs to a different doctor"
            )

        if record["record_status"] != "finalized":
            raise ValueError(
                "The medical record must be finalized before prescribing"
            )

    @staticmethod
    def validate_items(items):
        if not isinstance(items, list) or not items:
            raise ValueError(
                "At least one medicine is required"
            )

        validated_items = []

        required_fields = {
            "medicine_name",
            "dosage",
            "route",
            "frequency",
            "duration_days",
            "quantity"
        }

        for item in items:
            if not isinstance(item, dict):
                raise ValueError("Each medicine must be an object")

            missing = [
                field
                for field in required_fields
                if item.get(field) is None or item.get(field) == ""
            ]

            if missing:
                raise ValueError(
                    "Medicine is missing required fields: "
                    + ", ".join(missing)
                )

            if item["route"] not in PrescriptionService.VALID_ROUTES:
                raise ValueError(
                    "Invalid medicine administration route"
                )

            try:
                duration = int(item["duration_days"])
                quantity = float(item["quantity"])
            except (TypeError, ValueError):
                raise ValueError(
                    "Duration and quantity must be numeric"
                )

            if duration <= 0 or quantity <= 0:
                raise ValueError(
                    "Duration and quantity must be greater than zero"
                )

            validated_items.append({
                "medicine_name": str(item["medicine_name"]).strip(),
                "strength": item.get("strength"),
                "dosage": str(item["dosage"]).strip(),
                "route": item["route"],
                "frequency": str(item["frequency"]).strip(),
                "duration_days": duration,
                "quantity": quantity,
                "instructions": item.get("instructions")
            })

        return validated_items

    @staticmethod
    def create_prescription(
        hospital_id,
        patient_id,
        medical_record_id,
        doctor_membership_id,
        created_by,
        items,
        clinical_instructions=None,
        valid_until=None
    ):
        validated_items = PrescriptionService.validate_items(items)

        if valid_until:
            try:
                valid_until = date.fromisoformat(
                    str(valid_until)
                ).isoformat()
            except ValueError:
                raise ValueError(
                    "Validity date must use YYYY-MM-DD"
                )

            if date.fromisoformat(valid_until) < date.today():
                raise ValueError(
                    "Prescription validity date cannot be in the past"
                )

        PrescriptionService.validate_doctor(
            doctor_membership_id,
            hospital_id
        )

        PrescriptionService.validate_medical_record(
            medical_record_id,
            patient_id,
            doctor_membership_id,
            hospital_id
        )

        prescription_number = (
            "RX-"
            + datetime.now().strftime("%Y%m%d")
            + "-"
            + uuid4().hex[:8].upper()
        )

        client = get_supabase_admin()

        response = (
            client
            .table("prescriptions")
            .insert({
                "hospital_id": hospital_id,
                "patient_id": patient_id,
                "medical_record_id": medical_record_id,
                "doctor_membership_id": doctor_membership_id,
                "prescription_number": prescription_number,
                "prescription_status": "draft",
                "clinical_instructions": clinical_instructions,
                "valid_until": valid_until,
                "created_by": created_by
            })
            .execute()
        )

        if not response.data:
            raise RuntimeError(
                "Prescription could not be created"
            )

        prescription = response.data[0]

        try:
            item_rows = [
                {
                    **item,
                    "prescription_id": prescription["id"]
                }
                for item in validated_items
            ]

            client.table("prescription_items").insert(
                item_rows
            ).execute()

        except Exception:
            client.table("prescriptions").delete().eq(
                "id",
                prescription["id"]
            ).eq(
                "hospital_id",
                hospital_id
            ).execute()

            raise

        return PrescriptionService.get_prescription(
            prescription["id"],
            hospital_id
        )

    @staticmethod
    def issue_prescription(prescription_id, hospital_id):
        prescription = PrescriptionService.get_prescription(
            prescription_id,
            hospital_id
        )

        if not prescription:
            raise ValueError("Prescription not found")

        if prescription["prescription_status"] != "draft":
            raise ValueError(
                "Only draft prescriptions can be issued"
            )

        if not prescription.get("items"):
            raise ValueError(
                "A prescription must contain at least one medicine"
            )

        if prescription.get("valid_until"):
            if date.fromisoformat(
                prescription["valid_until"]
            ) < date.today():
                raise ValueError(
                    "This prescription has expired"
                )

        response = (
            get_supabase_admin()
            .table("prescriptions")
            .update({
                "prescription_status": "issued",
                "issued_at": datetime.now(
                    timezone.utc
                ).isoformat(),
                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", prescription_id)
            .eq("hospital_id", hospital_id)
            .eq("prescription_status", "draft")
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Prescription could not be issued"
            )

        return PrescriptionService.get_prescription(
            prescription_id,
            hospital_id
        )

    @staticmethod
    def cancel_prescription(
        prescription_id,
        hospital_id,
        cancellation_reason
    ):
        if not cancellation_reason or not cancellation_reason.strip():
            raise ValueError(
                "A cancellation reason is required"
            )

        prescription = PrescriptionService.get_prescription(
            prescription_id,
            hospital_id
        )

        if not prescription:
            raise ValueError("Prescription not found")

        if prescription["prescription_status"] == "cancelled":
            raise ValueError("Prescription is already cancelled")

        response = (
            get_supabase_admin()
            .table("prescriptions")
            .update({
                "prescription_status": "cancelled",
                "cancelled_at": datetime.now(
                    timezone.utc
                ).isoformat(),
                "cancellation_reason": cancellation_reason.strip(),
                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", prescription_id)
            .eq("hospital_id", hospital_id)
            .in_(
                "prescription_status",
                ["draft", "issued"]
            )
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Prescription could not be cancelled"
            )

        return PrescriptionService.get_prescription(
            prescription_id,
            hospital_id
        )

