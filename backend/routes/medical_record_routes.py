
from flask import Blueprint, request, jsonify, g, current_app

from ..services.medical_record_service import MedicalRecordService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


medical_record_bp = Blueprint("medical_records", __name__)


def _current_user_id():
    current_user = getattr(g, "current_user", None)

    if isinstance(current_user, dict):
        user_id = (
            current_user.get("id")
            or current_user.get("profile_id")
        )
    else:
        user_id = (
            getattr(current_user, "id", None)
            or getattr(current_user, "profile_id", None)
        )

    return user_id or getattr(g, "current_user_id", None)


def _is_patient():
    return (
        getattr(g, "current_access_type", None)
        == "patient"
    )


def _current_patient_id():
    patient_id = getattr(g, "current_patient_id", None)

    if patient_id:
        patient = getattr(g, "current_patient", None)

        if isinstance(patient, dict):
            if str(patient.get("profile_id")) != str(_current_user_id()):
                return None

            if str(patient.get("hospital_id")) != str(g.current_hospital_id):
                return None

            if patient.get("patient_status") != "active":
                return None

            if str(patient.get("id")) != str(patient_id):
                return None

            return patient_id

    patient = getattr(g, "current_patient", None)

    if not isinstance(patient, dict):
        return None

    if str(patient.get("profile_id")) != str(_current_user_id()):
        return None

    if str(patient.get("hospital_id")) != str(g.current_hospital_id):
        return None

    if patient.get("patient_status") != "active":
        return None

    return patient.get("id")


def _current_permissions():
    permissions = getattr(
        g,
        "current_permissions",
        set()
    ) or set()

    if isinstance(permissions, (list, tuple, set)):
        return set(permissions)

    return set()


def _record_access_scope():
    return MedicalRecordService.get_record_access_scope(
        hospital_id=g.current_hospital_id,
        user_id=_current_user_id(),
        memberships=getattr(g, "current_memberships", []),
        permissions=_current_permissions()
    )


def _record_allowed(record, access_scope):
    if not isinstance(access_scope, dict):
        return False

    if access_scope.get("scope") == "none":
        return False

    return MedicalRecordService.record_is_in_scope(
        record,
        access_scope
    )


def _patient_owns_record(record):
    patient_id = _current_patient_id()

    return bool(
        patient_id
        and isinstance(record, dict)
        and str(record.get("patient_id")) == str(patient_id)
    )


def _patient_scope_or_none(access_scope):
    """
    Treat both explicit patient authentication and a patient
    role returned by the service as patient-only access.
    """

    return (
        _is_patient()
        or (
            isinstance(access_scope, dict)
            and access_scope.get("scope") == "patient"
        )
    )


@medical_record_bp.get("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("medical_records.view")
def list_medical_records():
    try:
        limit = request.args.get("limit", 50, type=int)
        offset = request.args.get("offset", 0, type=int)

        if limit is None or offset is None:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        if limit < 1 or limit > 100 or offset < 0:
            return jsonify({
                "error": "Invalid pagination values"
            }), 400

        patient_ids = None
        doctor_membership_ids = None
        access_scope = None

        if _is_patient():
            patient_id = _current_patient_id()

            if not patient_id:
                return jsonify({
                    "error": "Active patient registration is required."
                }), 403

            patient_ids = [str(patient_id)]

        else:
            access_scope = _record_access_scope()
            scope = access_scope.get("scope")

            if scope == "none":
                return jsonify({
                    "medical_records": [],
                    "count": 0
                }), 200

            if scope == "doctor":
                doctor_membership_ids = (
                    access_scope.get("doctor_membership_ids", [])
                )

                if not doctor_membership_ids:
                    return jsonify({
                        "medical_records": [],
                        "count": 0
                    }), 200

            elif scope == "patient":
                patient_ids = access_scope.get(
                    "patient_ids",
                    []
                )

                if not patient_ids:
                    return jsonify({
                        "medical_records": [],
                        "count": 0
                    }), 200

            elif scope != "all":
                return jsonify({
                    "error": "Medical record access could not be verified."
                }), 403

        # For patient scope, ignore any patient_id supplied
        # through the URL. The authenticated patient's IDs
        # are the only IDs used in the database query.
        requested_patient_id = None

        if not _patient_scope_or_none(access_scope):
            requested_patient_id = request.args.get("patient_id")

        records = MedicalRecordService.list_records(
            hospital_id=g.current_hospital_id,
            patient_id=requested_patient_id,
            doctor_membership_id=(
                None if _patient_scope_or_none(access_scope)
                else request.args.get("doctor_membership_id")
            ),
            patient_ids=patient_ids,
            doctor_membership_ids=doctor_membership_ids,
            record_type=request.args.get("record_type"),
            record_status=request.args.get("record_status"),
            limit=limit,
            offset=offset
        )

        if _patient_scope_or_none(access_scope):
            if _is_patient():
                patient_id = _current_patient_id()

                if not patient_id:
                    return jsonify({
                        "error": "Active patient registration is required."
                    }), 403

                allowed_patient_ids = {str(patient_id)}
            else:
                allowed_patient_ids = {
                    str(item)
                    for item in (patient_ids or [])
                }

            records = [
                record
                for record in records
                if (
                    isinstance(record, dict)
                    and str(record.get("patient_id"))
                    in allowed_patient_ids
                )
            ]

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

        if _is_patient():
            if not _patient_owns_record(record):
                return jsonify({
                    "error": "Medical record not found"
                }), 404

        else:
            access_scope = _record_access_scope()

            if not _record_allowed(record, access_scope):
                return jsonify({
                    "error": "Medical record not found"
                }), 404

        return jsonify({
            "medical_record": record
        }), 200

    except ValueError as error:
        return jsonify({
            "error": str(error)
        }), 400

    except Exception:
        current_app.logger.exception(
            "Medical record retrieval failed"
        )

        return jsonify({
            "error": "Unable to retrieve medical record"
        }), 500


@medical_record_bp.post("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("medical_records.create")
def create_medical_record():
    if _is_patient():
        return jsonify({
            "error": "Patient accounts cannot create medical records"
        }), 403

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Request body must be a valid JSON object."
        }), 400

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
        access_scope = _record_access_scope()
        scope = access_scope.get("scope")

        if scope == "none":
            return jsonify({
                "error": (
                    "You do not have access to create medical records."
                )
            }), 403

        if scope == "patient":
            return jsonify({
                "error": "Patient accounts cannot create medical records"
            }), 403

        if scope == "doctor":
            allowed_memberships = {
                str(item)
                for item in (
                    access_scope.get("doctor_membership_ids", [])
                )
            }

            if str(data["doctor_membership_id"]) not in allowed_memberships:
                return jsonify({
                    "error": (
                        "You can only create medical records "
                        "under your own doctor account."
                    )
                }), 403

        elif scope != "all":
            return jsonify({
                "error": "Medical record access could not be verified."
            }), 403

        user_id = _current_user_id()

        if not user_id:
            return jsonify({
                "error": "Authenticated user could not be identified"
            }), 401

        record = MedicalRecordService.create_record(
            hospital_id=g.current_hospital_id,
            patient_id=data["patient_id"],
            doctor_membership_id=data["doctor_membership_id"],
            created_by=user_id,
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

        if not record:
            return jsonify({
                "error": "Medical record could not be created"
            }), 500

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
    if _is_patient():
        return jsonify({
            "error": "Patient accounts cannot update medical records"
        }), 403

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "error": "Request body must be a valid JSON object."
        }), 400

    try:
        existing_record = MedicalRecordService.get_record(
            record_id,
            g.current_hospital_id
        )

        if not existing_record:
            return jsonify({
                "error": "Medical record not found"
            }), 404

        access_scope = _record_access_scope()

        # A patient-scoped account may view its own records,
        # but must never edit or finalize them.
        if access_scope.get("scope") == "patient":
            return jsonify({
                "error": "Patient accounts cannot update medical records"
            }), 403

        if not _record_allowed(existing_record, access_scope):
            return jsonify({
                "error": "Medical record not found"
            }), 404

        user_id = _current_user_id()

        if not user_id:
            return jsonify({
                "error": "Authenticated user could not be identified"
            }), 401

        record = MedicalRecordService.update_record(
            record_id=record_id,
            hospital_id=g.current_hospital_id,
            updated_by=user_id,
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
    if _is_patient():
        return jsonify({
            "error": "Patient accounts cannot finalize medical records"
        }), 403

    try:
        existing_record = MedicalRecordService.get_record(
            record_id,
            g.current_hospital_id
        )

        if not existing_record:
            return jsonify({
                "error": "Medical record not found"
            }), 404

        access_scope = _record_access_scope()

        # Patient-scoped access is strictly read-only.
        if access_scope.get("scope") == "patient":
            return jsonify({
                "error": "Patient accounts cannot finalize medical records"
            }), 403

        if not _record_allowed(existing_record, access_scope):
            return jsonify({
                "error": "Medical record not found"
            }), 404

        record = MedicalRecordService.finalize_record(
            record_id,
            g.current_hospital_id
        )

        if not record:
            return jsonify({
                "error": "Medical record could not be finalized"
            }), 400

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
