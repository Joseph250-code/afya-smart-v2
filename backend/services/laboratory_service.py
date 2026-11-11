from datetime import datetime, timezone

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

    REVIEW_DECISIONS = {
        "normal",
        "abnormal",
        "critical"
    }

    @staticmethod
    def _client():
        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Laboratory database service is unavailable"
            )

        return client

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _text(value, field, required=False):
        if value is None:
            if required:
                raise ValueError(
                    f"{field} is required"
                )

            return None

        value = str(value).strip()

        if required and not value:
            raise ValueError(
                f"{field} is required"
            )

        return value or None

    # --------------------------------------------------
    # PATIENT VALIDATION
    # --------------------------------------------------

    @staticmethod
    def _validate_patient(patient_id, hospital_id):
        if not patient_id:
            raise ValueError(
                "Patient ID is required"
            )

        response = (
            LaboratoryService._client()
            .table("patients")
            .select(
                "id, hospital_id, patient_status"
            )
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not response.data:
            raise ValueError(
                "Patient does not belong to this hospital"
            )

        patient = response.data[0]

        if patient.get("patient_status") != "active":
            raise ValueError(
                "Patient account is not active"
            )

    # --------------------------------------------------
    # REQUEST RETRIEVAL
    # --------------------------------------------------

    @staticmethod
    def _get_request(request_id, hospital_id):
        if not request_id or not hospital_id:
            return None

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
    def get_request(
        request_id,
        hospital_id,
        include_pending_review=True
    ):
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
            .eq("hospital_id", hospital_id)
            .order("created_at")
            .execute()
        )

        results = results_response.data or []

        if not include_pending_review:
            results = [
                result
                for result in results
                if result.get("result_status") != "pending_review"
            ]

        record["results"] = results

        return record

    # --------------------------------------------------
    # LIST LABORATORY REQUESTS
    # --------------------------------------------------

    @staticmethod
    def list_requests(
        hospital_id,
        patient_id=None,
        request_status=None,
        limit=50,
        offset=0
    ):
        if not hospital_id:
            raise ValueError(
                "Hospital ID is required"
            )

        try:
            limit = int(limit)
            offset = int(offset)
        except (TypeError, ValueError):
            raise ValueError(
                "Invalid pagination values"
            )

        if limit < 1 or limit > 100:
            raise ValueError(
                "Limit must be between 1 and 100"
            )

        if offset < 0:
            raise ValueError(
                "Offset cannot be negative"
            )

        if request_status:
            request_status = str(
                request_status
            ).strip().lower()

            if (
                request_status
                not in LaboratoryService.VALID_REQUEST_STATUSES
            ):
                raise ValueError(
                    "Invalid laboratory request status"
                )

        query = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_id:
            query = query.eq(
                "patient_id",
                patient_id
            )

        if request_status:
            query = query.eq(
                "request_status",
                request_status
            )

        response = query.execute()

        return response.data or []

    # --------------------------------------------------
    # LIST ALL LABORATORY RESULTS FOR A HOSPITAL
    # --------------------------------------------------

    @staticmethod
    def list_results(
        hospital_id,
        patient_id=None,
        include_pending_review=True,
        limit=50,
        offset=0
    ):
        """
        Retrieve laboratory results across all requests
        belonging to one hospital.

        This is the service method used by:

            GET /api/laboratory/results

        Hospital isolation is enforced by hospital_id.

        When patient_id is supplied, results are restricted
        to that patient.

        When include_pending_review is False, results awaiting
        review are excluded.
        """

        if not hospital_id:
            raise ValueError(
                "Hospital ID is required"
            )

        try:
            limit = int(limit)
            offset = int(offset)
        except (TypeError, ValueError):
            raise ValueError(
                "Invalid pagination values"
            )

        if limit < 1 or limit > 100:
            raise ValueError(
                "Limit must be between 1 and 100"
            )

        if offset < 0:
            raise ValueError(
                "Offset cannot be negative"
            )

        query = (
            LaboratoryService._client()
            .table("laboratory_results")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if patient_id:
            query = query.eq(
                "patient_id",
                patient_id
            )

        if not include_pending_review:
            query = query.neq(
                "result_status",
                "pending_review"
            )

        response = query.execute()

        results = response.data or []

        if not results:
            return []

        # Retrieve associated requests in one additional query.
        # This provides test information without querying outside
        # the current hospital.
        request_ids = list({
            result.get("request_id")
            for result in results
            if result.get("request_id")
        })

        if not request_ids:
            return results

        requests_response = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .select(
                "id, patient_id, test_name, test_category, "
                "priority, request_status, appointment_id, "
                "created_at"
            )
            .eq("hospital_id", hospital_id)
            .in_("id", request_ids)
            .execute()
        )

        requests_by_id = {
            str(item["id"]): item
            for item in (requests_response.data or [])
        }

        enriched_results = []

        for result in results:
            item = dict(result)

            laboratory_request = requests_by_id.get(
                str(result.get("request_id"))
            )

            if laboratory_request:
                item["laboratory_request"] = laboratory_request

                # Convenient fields for frontend result tables.
                item["test_name"] = laboratory_request.get(
                    "test_name"
                )

                item["test_category"] = laboratory_request.get(
                    "test_category"
                )

                item["priority"] = laboratory_request.get(
                    "priority"
                )

                item["request_status"] = laboratory_request.get(
                    "request_status"
                )

            enriched_results.append(item)

        return enriched_results

    # --------------------------------------------------
    # CREATE LABORATORY REQUEST
    # --------------------------------------------------

    @staticmethod
    def create_request(
        hospital_id,
        requested_by,
        data
    ):
        if not isinstance(data, dict):
            raise ValueError(
                "Request data must be an object"
            )

        if not hospital_id or not requested_by:
            raise ValueError(
                "Hospital and requesting user are required"
            )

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

        if priority not in {
            "normal",
            "urgent",
            "emergency"
        }:
            raise ValueError(
                "Invalid laboratory test priority"
            )

        LaboratoryService._validate_patient(
            patient_id,
            hospital_id
        )

        appointment_id = data.get("appointment_id")

        if appointment_id:
            appointment_response = (
                LaboratoryService._client()
                .table("appointments")
                .select(
                    "id, hospital_id, patient_id"
                )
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

            if str(
                appointment.get("patient_id")
            ) != str(patient_id):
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

    # --------------------------------------------------
    # RECORD RESULTS
    # --------------------------------------------------

    @staticmethod
    def record_results(
        hospital_id,
        request_id,
        recorded_by,
        data
    ):
        if not isinstance(data, dict):
            raise ValueError(
                "Result data must be an object"
            )

        if not recorded_by:
            raise ValueError(
                "The recording user could not be identified"
            )

        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError(
                "Laboratory request not found"
            )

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

        # New results must enter the review workflow.
        # The submitting user cannot bypass review by sending
        # normal, abnormal or critical as the initial status.
        supplied_status = data.get("result_status")

        if supplied_status:
            supplied_status = str(
                supplied_status
            ).strip().lower()

            if supplied_status != "pending_review":
                raise ValueError(
                    "New laboratory results must be submitted "
                    "with pending_review status."
                )

        result = {
            "hospital_id": hospital_id,
            "request_id": request_id,
            "patient_id": laboratory_request["patient_id"],
            "result_value": result_value,
            "result_unit": result_unit,
            "reference_range": reference_range,
            "interpretation": interpretation,
            "result_status": "pending_review",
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

        # Recording results does not complete the request.
        update_response = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .update({
                "request_status": "in_progress",
                "updated_at": LaboratoryService._now()
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .in_(
                "request_status",
                ["pending", "in_progress"]
            )
            .execute()
        )

        if not update_response.data:
            raise RuntimeError(
                "Result was saved, but the laboratory request "
                "status could not be updated."
            )

        return LaboratoryService.get_request(
            request_id,
            hospital_id
        )

    # --------------------------------------------------
    # REVIEW RESULTS
    # --------------------------------------------------

    @staticmethod
    def review_result(
        hospital_id,
        request_id,
        result_id,
        reviewed_by,
        result_status
    ):
        if not reviewed_by:
            raise ValueError(
                "The reviewing user could not be identified"
            )

        result_status = str(
            result_status or ""
        ).strip().lower()

        if result_status not in LaboratoryService.REVIEW_DECISIONS:
            raise ValueError(
                "Review decision must be normal, abnormal or critical"
            )

        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError(
                "Laboratory request not found"
            )

        if laboratory_request.get("request_status") == "cancelled":
            raise ValueError(
                "Cancelled laboratory requests cannot be reviewed"
            )

        if laboratory_request.get("request_status") == "completed":
            raise ValueError(
                "This laboratory request has already been completed"
            )

        result_response = (
            LaboratoryService._client()
            .table("laboratory_results")
            .select("*")
            .eq("id", result_id)
            .eq("request_id", request_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        if not result_response.data:
            raise ValueError(
                "Laboratory result not found"
            )

        existing_result = result_response.data[0]

        if existing_result.get("result_status") != "pending_review":
            raise ValueError(
                "This laboratory result has already been reviewed"
            )

        update_response = (
            LaboratoryService._client()
            .table("laboratory_results")
            .update({
                "result_status": result_status
            })
            .eq("id", result_id)
            .eq("request_id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("result_status", "pending_review")
            .execute()
        )

        if not update_response.data:
            raise ValueError(
                "Laboratory result could not be reviewed. "
                "It may already have been reviewed."
            )

        all_results_response = (
            LaboratoryService._client()
            .table("laboratory_results")
            .select("id, result_status")
            .eq("request_id", request_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        all_results = all_results_response.data or []

        if not all_results:
            raise ValueError(
                "No laboratory results were found for this request"
            )

        has_pending_results = any(
            item.get("result_status") == "pending_review"
            for item in all_results
        )

        next_request_status = (
            "in_progress"
            if has_pending_results
            else "completed"
        )

        status_update = (
            LaboratoryService._client()
            .table("laboratory_requests")
            .update({
                "request_status": next_request_status,
                "updated_at": LaboratoryService._now()
            })
            .eq("id", request_id)
            .eq("hospital_id", hospital_id)
            .eq("request_status", "in_progress")
            .execute()
        )

        if not status_update.data:
            raise RuntimeError(
                "The result was reviewed, but the laboratory "
                "request status could not be updated."
            )

        return LaboratoryService.get_request(
            request_id,
            hospital_id
        )

    # --------------------------------------------------
    # GET RESULTS FOR ONE REQUEST
    # --------------------------------------------------

    @staticmethod
    def get_results(
        hospital_id,
        request_id,
        include_pending_review=True
    ):
        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError(
                "Laboratory request not found"
            )

        query = (
            LaboratoryService._client()
            .table("laboratory_results")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("request_id", request_id)
            .order("created_at")
        )

        if not include_pending_review:
            query = query.neq(
                "result_status",
                "pending_review"
            )

        response = query.execute()

        return response.data or []

    # --------------------------------------------------
    # UPDATE REQUEST STATUS
    # --------------------------------------------------

    @staticmethod
    def update_request_status(
        hospital_id,
        request_id,
        status,
        updated_by
    ):
        if not updated_by:
            raise ValueError(
                "The updating user could not be identified"
            )

        status = str(
            status or ""
        ).strip().lower()

        if status not in LaboratoryService.VALID_REQUEST_STATUSES:
            raise ValueError(
                "Invalid laboratory request status"
            )

        laboratory_request = LaboratoryService._get_request(
            request_id,
            hospital_id
        )

        if not laboratory_request:
            raise ValueError(
                "Laboratory request not found"
            )

        current_status = laboratory_request.get(
            "request_status"
        )

        if current_status in {
            "completed",
            "cancelled"
        }:
            raise ValueError(
                "Completed or cancelled requests cannot be modified"
            )

        if status == "completed":
            results_response = (
                LaboratoryService._client()
                .table("laboratory_results")
                .select("id, result_status")
                .eq("request_id", request_id)
                .eq("hospital_id", hospital_id)
                .execute()
            )

            results = results_response.data or []

            if not results:
                raise ValueError(
                    "At least one result must be recorded before completion"
                )

            if any(
                result.get("result_status") == "pending_review"
                for result in results
            ):
                raise ValueError(
                    "All laboratory results must be reviewed "
                    "before completing this request"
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
            .in_(
                "request_status",
                ["pending", "in_progress"]
            )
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
