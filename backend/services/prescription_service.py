
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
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

    VALID_STATUSES = {
        "draft",
        "issued",
        "cancelled"
    }

    @staticmethod
    def _client():
        return get_supabase_admin()

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _clean_text(value, field_name, required=False):
        if value is None:
            if required:
                raise ValueError(f"{field_name} is required")
            return None

        value = str(value).strip()

        if required and not value:
            raise ValueError(f"{field_name} is required")

        return value or None

    @staticmethod
    def get_prescription(prescription_id, hospital_id):
        client = PrescriptionService._client()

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
        try:
            limit = int(limit)
            offset = int(offset)
        except (TypeError, ValueError):
            raise ValueError("Invalid pagination values")

        if limit < 1 or limit > 100:
            raise ValueError("Limit must be between 1 and 100")

        if offset < 0:
            raise ValueError("Offset cannot be negative")

        query = (
            PrescriptionService._client()
            .table("prescriptions")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if prescription_status:
            if prescription_status not in PrescriptionService.VALID_STATUSES:
                raise ValueError("Invalid prescription status")

            query = query.eq(
                "prescription_status",
                prescription_status
            )

        response = query.execute()

        return response.data or []

    @staticmethod
    def validate_doctor(
        doctor_membership_id,
        hospital_id,
        created_by
    ):
        if not doctor_membership_id or not created_by:
            raise ValueError(
                "Doctor membership and authenticated user are required"
            )

        client = PrescriptionService._client()

        membership_response = (
            client
            .table("hospital_memberships")
            .select("id, role_id, profile_id")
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

        if str(membership.get("profile_id")) != str(created_by):
            raise ValueError(
                "You cannot create prescriptions using another doctor's membership"
            )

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
            role.get("code") != "doctor"
            or role.get("role_scope") != "hospital"
        ):
            raise ValueError(
                "Only an authorised hospital doctor can create prescriptions"
            )

    @staticmethod
    def validate_patient(patient_id, hospital_id):
        response = (
            PrescriptionService._client()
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

        if response.data[0].get("patient_status") != "active":
            raise ValueError("Patient account is not active")

    @staticmethod
    def validate_medical_record(
        medical_record_id,
        patient_id,
        doctor_membership_id,
        hospital_id
    ):
        response = (
            PrescriptionService._client()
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

        if str(record.get("patient_id")) != str(patient_id):
            raise ValueError(
                "Medical record belongs to a different patient"
            )

        if str(record.get("doctor_membership_id")) != str(
            doctor_membership_id
        ):
            raise ValueError(
                "Medical record belongs to a different doctor"
            )

        if record.get("record_status") != "finalized":
            raise ValueError(
                "The medical record must be finalized before prescribing"
            )

    @staticmethod
    def validate_items(items):
        if not isinstance(items, list) or not items:
            raise ValueError("At least one medicine is required")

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
                    + ", ".join(sorted(missing))
                )

            medicine_name = PrescriptionService._clean_text(
                item.get("medicine_name"),
                "Medicine name",
                required=True
            )

            dosage = PrescriptionService._clean_text(
                item.get("dosage"),
                "Dosage",
                required=True
            )

            frequency = PrescriptionService._clean_text(
                item.get("frequency"),
                "Frequency",
                required=True
            )

            route = str(item.get("route")).strip().lower()

            if route not in PrescriptionService.VALID_ROUTES:
                raise ValueError(
                    f"Invalid medicine administration route: {route}"
                )

            try:
                duration = int(item["duration_days"])
                quantity = Decimal(str(item["quantity"]))
            except (TypeError, ValueError, InvalidOperation):
                raise ValueError(
                    "Duration and quantity must be numeric"
                )

            if duration <= 0:
                raise ValueError(
                    "Duration must be greater than zero"
                )

            if not quantity.is_finite() or quantity <= 0:
                raise ValueError(
                    "Quantity must be a positive valid number"
                )

            medicine_id = item.get("medicine_id")

            if medicine_id is not None:
                medicine_response = (
                    PrescriptionService._client()
                    .table("pharmacy_medicines")
                    .select("id, hospital_id, is_active")
                    .eq("id", medicine_id)
                    .limit(1)
                    .execute()
                )

                if not medicine_response.data:
                    raise ValueError(
                        f"Medicine {medicine_name} was not found"
                    )

                medicine = medicine_response.data[0]

                if str(medicine.get("hospital_id")) != str(
                    item.get("hospital_id")
                ) and item.get("hospital_id"):
                    raise ValueError(
                        "Medicine belongs to a different hospital"
                    )

                if medicine.get("is_active") is not True:
                    raise ValueError(
                        f"Medicine {medicine_name} is inactive"
                    )

            validated_items.append({
                "medicine_id": medicine_id,
                "medicine_name": medicine_name,
                "strength": PrescriptionService._clean_text(
                    item.get("strength"),
                    "Strength"
                ),
                "dosage": dosage,
                "route": route,
                "frequency": frequency,
                "duration_days": duration,
                "quantity": float(quantity),
                "instructions": PrescriptionService._clean_text(
                    item.get("instructions"),
                    "Medicine instructions"
                )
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

        PrescriptionService.validate_patient(
            patient_id,
            hospital_id
        )

        PrescriptionService.validate_doctor(
            doctor_membership_id,
            hospital_id,
            created_by
        )

        PrescriptionService.validate_medical_record(
            medical_record_id,
            patient_id,
            doctor_membership_id,
            hospital_id
        )

        if valid_until:
            try:
                valid_until = date.fromisoformat(
                    str(valid_until)
                ).isoformat()
            except (TypeError, ValueError):
                raise ValueError(
                    "Validity date must use YYYY-MM-DD"
                )

            if date.fromisoformat(valid_until) < date.today():
                raise ValueError(
                    "Prescription validity date cannot be in the past"
                )

        prescription_number = (
            "RX-"
            + datetime.now(timezone.utc).strftime("%Y%m%d")
            + "-"
            + uuid4().hex[:8].upper()
        )

        client = PrescriptionService._client()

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
                "clinical_instructions": PrescriptionService._clean_text(
                    clinical_instructions,
                    "Clinical instructions"
                ),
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

            item_response = (
                client
                .table("prescription_items")
                .insert(item_rows)
                .execute()
            )

            if not item_response.data:
                raise RuntimeError(
                    "Prescription items could not be created"
                )

        except Exception:
            client.table("prescription_items").delete().eq(
                "prescription_id",
                prescription["id"]
            ).execute()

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

        if prescription.get("prescription_status") != "draft":
            raise ValueError(
                "Only draft prescriptions can be issued"
            )

        if not prescription.get("items"):
            raise ValueError(
                "A prescription must contain at least one medicine"
            )

        if prescription.get("valid_until"):
            expiry_date = date.fromisoformat(
                prescription["valid_until"]
            )

            if expiry_date < date.today():
                raise ValueError("This prescription has expired")

        now = PrescriptionService._now()

        response = (
            PrescriptionService._client()
            .table("prescriptions")
            .update({
                "prescription_status": "issued",
                "issued_at": now,
                "updated_at": now
            })
            .eq("id", prescription_id)
            .eq("hospital_id", hospital_id)
            .eq("prescription_status", "draft")
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Prescription could not be issued. It may have already changed."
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
        reason = PrescriptionService._clean_text(
            cancellation_reason,
            "Cancellation reason",
            required=True
        )

        prescription = PrescriptionService.get_prescription(
            prescription_id,
            hospital_id
        )

        if not prescription:
            raise ValueError("Prescription not found")

        if prescription.get("prescription_status") == "cancelled":
            raise ValueError("Prescription is already cancelled")

        if prescription.get("dispensing_status") == "dispensed":
            raise ValueError(
                "A dispensed prescription cannot be cancelled"
            )

        now = PrescriptionService._now()

        response = (
            PrescriptionService._client()
            .table("prescriptions")
            .update({
                "prescription_status": "cancelled",
                "cancelled_at": now,
                "cancellation_reason": reason,
                "updated_at": now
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
                "Prescription could not be cancelled. Its status may have changed."
            )

        return PrescriptionService.get_prescription(
            prescription_id,
            hospital_id
        )
