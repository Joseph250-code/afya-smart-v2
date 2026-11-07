
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from ..extensions import get_supabase_admin


class LaboratoryService:

    VALID_REQUEST_STATUSES = {
        "pending",
        "in_progress",
        "completed",
        "cancelled"
    }

    VALID_RESULT_STATUSES = {
        "normal",
        "abnormal",
        "critical",
        "pending_review"
    }

    @staticmethod
    def _client():
        return get_supabase_admin()

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _text(value, field, required=False):
        if value is None:
            if required:
                raise ValueError(f"{field} is required")
            return None

        value = str(value).strip()

        if required and not value:
            raise ValueError(f"{field} is required")

        return value or None

    @staticmethod
    def _validate_patient(patient_id, hospital_id):
        if not patient_id:
            raise ValueError("Patient ID is required")

        response = (
            LaboratoryService._client()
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
    def _get_request(request_id, hospital_id):
        response = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .select("*")
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            return None

        return response.data[0]

    @staticmethod
    def get_request(request_id, hospital_id):
        record = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not record:
            return None

        results_response = (
            LaboratoryService._client()
            .table("laboratory_results")
            .select("*")
            .eq("request_id", request_id)
            .order("created_at")
            .execute()
        )

        record["results"] = results_response.data or []

        return record

    @staticmethod
    def list_requests(
        hospital_id,
        patient_id=None,
        request_status=None,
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

        if request_status:
            if request_status not in LaboratoryService.VALID_REQUEST_STATUSES:
                raise ValueError("Invalid laboratory request status")

        query = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if request_status:
            query = query.eq("request_status", request_status)

        response = query.execute()

        return response.data or []

    @staticmethod
    def create_request(
        hospital_id,
        requested_by,
        data
    ):
        if not isinstance(data, dict):
            raise ValueError("Request data must be an object")

        patient_id = data.get("patient_id")
        test_name = LaboratoryService._text(
            data.get("test_name"),
            "Test name",
            required=True
        )

        test_category = LaboratoryService._text(
            data.get("test_category"),
            "Test category"
        )

        priority = str(
            data.get("priority", "normal")
        ).strip().lower()

        if priority not in {"normal", "urgent", "emergency"}:
            raise ValueError("Invalid laboratory test priority")

        LaboratoryService._validate_patient(
            patient_id,
            hospital_id
        )

        appointment_id = data.get("appointment_id")

        if appointment_id:
            appointment_response = (
                LaboratoryService._client()
                .table("appointments")
                .select("id, hospital_id, patient_id")
                .eq("id", appointment_id)
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )

            if not appointment_response.data:
                raise ValueError(
                    "Appointment does not belong to this hospital"
                )

            appointment = appointment_response.data[0]

            if str(appointment.get("patient_id")) != str(patient_id):
                raise ValueError(
                    "Appointment belongs to a different patient"
                )

        row = {
            "hospital_id": hospital_id,
            "patient_id": patient_id,
            "appointment_id": appointment_id,
            "test_name": test_name,
            "test_category": test_category,
            "clinical_notes": LaboratoryService._text(
                data.get("clinical_notes"),
                "Clinical notes"
            ),
            "priority": priority,
            "request_status": "pending",
            "requested_by": requested_by,
            "created_at": LaboratoryService._now()
        }

        response = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .insert(row)
            .execute()
        )

        if not response.data:
            raise RuntimeError(
                "Laboratory request could not be created"
            )

        return LaboratoryService.get_request(
            response.data[0]["id"],
            hospital_id
        )

    @staticmethod
    def record_results(
        hospital_id,
        request_id,
        recorded_by,
        data
    ):
        if not isinstance(data, dict):
            raise ValueError("Result data must be an object")

        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError("Laboratory request not found")

        if laboratory_request.get("request_status") in {
            "completed",
            "cancelled"
        }:
            raise ValueError(
                "Results cannot be added to a completed or cancelled request"
            )

        result_value = LaboratoryService._text(
            data.get("result_value"),
            "Result value",
            required=True
        )

        result_unit = LaboratoryService._text(
            data.get("result_unit"),
            "Result unit"
        )

        reference_range = LaboratoryService._text(
            data.get("reference_range"),
            "Reference range"
        )

        interpretation = LaboratoryService._text(
            data.get("interpretation"),
            "Interpretation"
        )

        result_status = str(
            data.get("result_status", "pending_review")
        ).strip().lower()

        if result_status not in LaboratoryService.VALID_RESULT_STATUSES:
            raise ValueError("Invalid laboratory result status")

        result = {
            "hospital_id": hospital_id,
            "request_id": request_id,
            "patient_id": laboratory_request["patient_id"],
            "result_value": result_value,
            "result_unit": result_unit,
            "reference_range": reference_range,
            "interpretation": interpretation,
            "result_status": result_status,
            "notes": LaboratoryService._text(
                data.get("notes"),
                "Result notes"
            ),
            "recorded_by": recorded_by,
            "created_at": LaboratoryService._now()
        }

        response = (
            LaboratoryService._client()
            .table("laboratory_results")
            .insert(result)
            .execute()
        )

        if not response.data:
            raise RuntimeError(
                "Laboratory results could not be saved"
            )

        (
            LaboratoryService._client()
            .table("laboratory_requests")
            .update({
                "request_status": "completed",
                "updated_at": LaboratoryService._now()
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return LaboratoryService.get_request(
            request_id,
            hospital_id
        )

    @staticmethod
    def get_results(hospital_id, request_id):
        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError("Laboratory request not found")

        response = (
            LaboratoryService._client()
            .table("laboratory_results")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("request_id", request_id)
            .order("created_at")
            .execute()
        )

        return response.data or []

    @staticmethod
    def update_request_status(
        hospital_id,
        request_id,
        status,
        updated_by
    ):
        status = str(status).strip().lower()

        if status not in LaboratoryService.VALID_REQUEST_STATUSES:
            raise ValueError("Invalid laboratory request status")

        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError("Laboratory request not found")

        current_status = laboratory_request.get("request_status")

        if current_status in {"completed", "cancelled"}:
            raise ValueError(
                "Completed or cancelled requests cannot be modified"
            )

        if status == "completed":
            results_response = (
                LaboratoryService._client()
                .table("laboratory_results")
                .select("id")
                .eq("request_id", request_id)
                .eq("hospital_id", hospital_id)
                .limit(1)
                .execute()
            )

            if not results_response.data:
                raise ValueError(
                    "At least one result must be recorded before completion"
                )

        response = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .update({
                "request_status": status,
                "updated_at": LaboratoryService._now()
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        if not response.data:
            raise RuntimeError(
                "Laboratory request status could not be updated"
            )

        return LaboratoryService.get_request(
            request_id,
            hospital_id
        )

