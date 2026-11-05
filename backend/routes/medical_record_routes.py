

from flask import Blueprint, request, jsonify, g, current_app

from ..services.medical_record_service import MedicalRecordService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


medical_record_bp = Blueprint(
    "medical_records",
    __name__,
    url_prefix="/api/medical-records"
)


@medical_record_bp.get("/")
@authentication_required
@hospital_access_required
@permission_required("medical_records.view")
def list_medical_records():
    try:
        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        records = MedicalRecordService.list_records(
            hospital_id=g.current_hospital_id,
            patient_id=request.args.get("patient_id"),
            doctor_membership_id=request.args.get(
                "doctor_membership_id"
            ),
            record_type=request.args.get("record_type"),
            record_status=request.args.get("record_status"),
            limit=limit,
            offset=offset
        )

        return jsonify({
            "medical_records": records,
            "count": len(records)
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Medical record listing failed"
        )

        return jsonify({
            "error": "Unable to retrieve medical records"
        }), 500


@medical_record_bp.get("/<record_id>")
@authentication_required
@hospital_access_required
@permission_required("medical_records.view")
def get_medical_record(record_id):
    try:
        record = MedicalRecordService.get_record(
            record_id,
            g.current_hospital_id
        )

        if not record:
            return jsonify({
                "error": "Medical record not found"
            }), 404

        return jsonify({
            "medical_record": record
        }), 200

    except Exception:
        current_app.logger.exception(
            "Medical record retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve medical record"
        }), 500


@medical_record_bp.post("/")
@authentication_required
@hospital_access_required
@permission_required("medical_records.create")
def create_medical_record():
    data = request.get_json(silent=True) or {}

    required_fields = [
        "patient_id",
        "doctor_membership_id"
    ]

    missing_fields = [
        field
        for field in required_fields
        if not data.get(field)
    ]

    if missing_fields:
        return jsonify({
            "error": "Required medical record fields are missing",
            "missing_fields": missing_fields
        }), 400

    try:
        record = MedicalRecordService.create_record(
            hospital_id=g.current_hospital_id,
            patient_id=data["patient_id"],
            doctor_membership_id=data["doctor_membership_id"],
            created_by=g.current_user.id,
            appointment_id=data.get("appointment_id"),
            record_type=data.get(
                "record_type",
                "consultation"
            ),
            chief_complaint=data.get("chief_complaint"),
            symptoms=data.get("symptoms"),
            examination_findings=data.get(
                "examination_findings"
            ),
            diagnosis=data.get("diagnosis"),
            assessment=data.get("assessment"),
            treatment_plan=data.get("treatment_plan"),
            clinical_notes=data.get("clinical_notes"),
            follow_up_date=data.get("follow_up_date")
        )

        return jsonify({
            "message": "Medical record created successfully",
            "medical_record": record
        }), 201

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Medical record creation failed"
        )

        return jsonify({
            "error": "Unable to create medical record"
        }), 500


@medical_record_bp.patch("/<record_id>")
@authentication_required
@hospital_access_required
@permission_required("medical_records.update")
def update_medical_record(record_id):
    data = request.get_json(silent=True) or {}

    try:
        record = MedicalRecordService.update_record(
            record_id=record_id,
            hospital_id=g.current_hospital_id,
            updated_by=g.current_user.id,
            updates=data
        )

        if not record:
            return jsonify({
                "error": "Medical record could not be updated"
            }), 404

        return jsonify({
            "message": "Medical record updated successfully",
            "medical_record": record
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Medical record update failed"
        )

        return jsonify({
            "error": "Unable to update medical record"
        }), 500


@medical_record_bp.post("/<record_id>/finalize")
@authentication_required
@hospital_access_required
@permission_required("medical_records.update")
def finalize_medical_record(record_id):
    try:
        record = MedicalRecordService.finalize_record(
            record_id,
            g.current_hospital_id
        )

        return jsonify({
            "message": "Medical record finalized successfully",
            "medical_record": record
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Medical record finalization failed"
        )

        return jsonify({
            "error": "Unable to finalize medical record"
        }), 500
