
from decimal import Decimal, InvalidOperation

from flask import (
    Blueprint,
    jsonify,
    request,
    g,
    current_app,
)

from ..services.billing_service import BillingService
from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


billing_bp = Blueprint("billing", __name__)


PATIENT_ACCESS_TYPES = {
    "patient",
    "registered_patient",
    "hospital_patient",
}

STAFF_ACCESS_TYPES = {
    "staff",
    "hospital_staff",
    "admin",
    "hospital_admin",
    "platform_admin",
}


def _user_id():
    for attribute in ("current_user_id", "user_id"):
        value = getattr(g, attribute, None)

        if value:
            return value

    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        return user.get("id") or user.get("profile_id")

    if user:
        return (
            getattr(user, "id", None)
            or getattr(user, "profile_id", None)
        )

    return None


def _current_patient():
    patient = getattr(g, "current_patient", None)

    if not isinstance(patient, dict):
        return None

    user_id = _user_id()
    hospital_id = getattr(
        g,
        "current_hospital_id",
        None,
    )

    if not user_id or not hospital_id:
        return None

    if str(patient.get("profile_id")) != str(user_id):
        return None

    if str(patient.get("hospital_id")) != str(hospital_id):
        return None

    if str(patient.get("patient_status", "")).strip().lower() != "active":
        return None

    if not patient.get("id"):
        return None

    return patient


def _is_patient():
    """
    Identify patient access without relying on one exact middleware label.

    Explicit staff access remains staff access. When the middleware does
    not provide an access type, a valid active patient record belonging
    to the authenticated profile can establish patient context.
    """
    access_type = str(
        getattr(g, "current_access_type", "") or ""
    ).strip().lower()

    if access_type in PATIENT_ACCESS_TYPES:
        return _current_patient() is not None

    if access_type in STAFF_ACCESS_TYPES:
        return False

    return _current_patient() is not None


def _current_patient_id():
    patient = _current_patient()

    return patient.get("id") if patient else None


def _invoice_belongs_to_current_patient(invoice):
    patient_id = _current_patient_id()

    if not patient_id or not isinstance(invoice, dict):
        return False

    invoice_patient_id = invoice.get("patient_id")

    if invoice_patient_id is not None:
        return str(invoice_patient_id) == str(patient_id)

    related_patient = invoice.get("patients")

    if isinstance(related_patient, list):
        related_patient = (
            related_patient[0]
            if related_patient
            else None
        )

    if not isinstance(related_patient, dict):
        return False

    return (
        str(related_patient.get("id"))
        == str(patient_id)
    )


def _role_codes():
    memberships = (
        getattr(g, "current_memberships", [])
        or []
    )

    role_ids = list({
        item.get("role_id")
        for item in memberships
        if isinstance(item, dict)
        and item.get("role_id")
    })

    if not role_ids:
        return set()

    database = get_supabase_admin()

    if database is None:
        return set()

    response = (
        database
        .table("roles")
        .select("id,code")
        .in_("id", role_ids)
        .execute()
    )

    return {
        str(role.get("code")).strip().lower()
        for role in (response.data or [])
        if isinstance(role, dict)
        and role.get("code")
    }


def _has_hospital_financial_access():
    # Patients must never receive hospital-wide financial visibility.
    if _is_patient():
        return False

    roles = _role_codes()

    if "hospital_admin" in roles:
        return True

    permissions = (
        getattr(g, "current_permissions", set())
        or set()
    )

    if not isinstance(permissions, (set, list, tuple)):
        permissions = set()

    return bool({
        "payments.view",
        "payments.manage",
    } & set(permissions))


def _has_patient_self_access():
    """
    A verified patient record can coexist with a staff membership.

    The hospital middleware preserves both contexts, but marks the
    request as staff when an active staff membership exists. This
    helper checks the patient record itself so self-service billing
    remains available without granting hospital-wide visibility.
    """
    return _current_patient() is not None


def _require_invoice_read_access():
    """
    Patient access is limited to their own active hospital record.
    Staff access requires a hospital financial permission.
    """
    if _is_patient():
        if not _current_patient():
            raise PermissionError(
                "An active patient registration is required."
            )
        return

    if not _has_hospital_financial_access():
        raise PermissionError(
            "This action requires hospital financial permissions."
        )


def _error(message, status=400):
    return jsonify({
        "success": False,
        "error": str(message),
    }), status


def _success(data, message="Success", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data,
    }), status


def _request_data():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ValueError(
            "Request body must be a valid JSON object"
        )

    return data


def _require_user():
    user_id = _user_id()

    if not user_id:
        raise PermissionError(
            "Authenticated user could not be identified"
        )

    return user_id


def _limit(default=100, maximum=500):
    try:
        value = int(
            request.args.get("limit", default)
        )
    except (TypeError, ValueError):
        raise ValueError(
            "Limit must be a valid integer"
        )

    if value < 1 or value > maximum:
        raise ValueError(
            f"Limit must be between 1 and {maximum}"
        )

    return value


def _patient_invoices():
    patient = _current_patient()

    if not patient:
        raise PermissionError(
            "Active patient registration is required."
        )

    # The service resolves the patient's hospital record using the
    # authenticated profile ID and selected hospital ID.
    invoices = BillingService.get_patient_invoices(
        g.current_hospital_id,
        _require_user(),
        _limit(),
    )

    # Apply a second ownership check before returning any invoice.
    return [
        invoice
        for invoice in (invoices or [])
        if _invoice_belongs_to_current_patient(invoice)
    ]


def _outstanding_patient_invoices():
    invoices = _patient_invoices()

    outstanding = [
        invoice
        for invoice in invoices
        if invoice.get("invoice_status") in {
            "issued",
            "partially_paid",
            "overdue",
        }
    ]

    total = Decimal("0.00")

    for invoice in outstanding:
        try:
            balance = Decimal(
                str(invoice.get("balance_due", 0))
            )
        except (InvalidOperation, TypeError, ValueError):
            raise RuntimeError(
                "An invoice has an invalid balance"
            )

        if not balance.is_finite() or balance < 0:
            raise RuntimeError(
                "An invoice has an invalid balance"
            )

        total += balance

    return {
        "invoices": outstanding,
        "count": len(outstanding),
        "total_outstanding": float(
            total.quantize(Decimal("0.01"))
        ),
        "currency": "KES",
    }


@billing_bp.route(
    "/invoices",
    methods=["POST"],
)
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def create_invoice():
    if _is_patient():
        return _error(
            "Patients cannot create invoices.",
            403,
        )

    try:
        invoice = BillingService.create_invoice(
            g.current_hospital_id,
            _require_user(),
            _request_data(),
        )

        return _success(
            invoice,
            "Invoice created and issued successfully",
            201,
        )

    except PermissionError as error:
        return _error(error, 403)

    except ValueError as error:
        return _error(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create invoice"
        )

        return _error(
            "Unable to create invoice",
            500,
        )


@billing_bp.route(
    "/invoices",
    methods=["GET"],
)
@authentication_required
@hospital_access_required
def list_invoices():
    try:
        if (
            _is_patient()
            or (
                _has_patient_self_access()
                and not _has_hospital_financial_access()
            )
        ):
            # Patient-only access remains scoped to the authenticated
            # profile's patient record, even when the account also has
            # a staff membership in this hospital.
            invoices = _patient_invoices()
        else:
            _require_invoice_read_access()

            invoices = BillingService.list_invoices(
                g.current_hospital_id,
                patient_id=request.args.get("patient_id"),
                invoice_status=request.args.get("status"),
                limit=_limit(),
            )

        return _success({
            "invoices": invoices,
            "count": len(invoices),
        }, "Invoices retrieved successfully")

    except PermissionError as error:
        return _error(error, 403)

    except ValueError as error:
        return _error(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve invoices"
        )

        return _error(
            "Unable to retrieve invoices",
            500,
        )


@billing_bp.route(
    "/invoices/mine",
    methods=["GET"],
)
@authentication_required
@hospital_access_required
def my_invoices():
    try:
        # This endpoint is always self-scoped. A valid patient record
        # is sufficient, even if hospital middleware selected the
        # account's separate staff context for this request.
        if not _has_patient_self_access():
            return _error(
                "This endpoint is reserved for patient accounts.",
                403,
            )

        invoices = _patient_invoices()

        return _success({
            "invoices": invoices,
            "count": len(invoices),
        }, "Your invoices retrieved successfully")

    except PermissionError as error:
        return _error(error, 403)

    except ValueError as error:
        return _error(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient invoices"
        )

        return _error(
            "Unable to retrieve your invoices",
            500,
        )


@billing_bp.route(
    "/invoices/<invoice_id>",
    methods=["GET"],
)
@authentication_required
@hospital_access_required
def get_invoice(invoice_id):
    try:
        patient_self_access = (
            _has_patient_self_access()
            and (
                _is_patient()
                or not _has_hospital_financial_access()
            )
        )

        if not patient_self_access:
            _require_invoice_read_access()

        invoice = BillingService.get_invoice(
            g.current_hospital_id,
            invoice_id,
        )

        if not invoice:
            return _error(
                "Invoice not found",
                404,
            )

        if patient_self_access:
            if not _invoice_belongs_to_current_patient(invoice):
                # Return the same response as a missing invoice so
                # another patient's invoice cannot be discovered.
                return _error(
                    "Invoice not found",
                    404,
                )

        return _success(
            invoice,
            "Invoice retrieved successfully",
        )

    except PermissionError as error:
        return _error(error, 403)

    except ValueError as error:
        status = (
            404
            if str(error) == "Invoice not found"
            else 400
        )

        return _error(error, status)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve invoice"
        )

        return _error(
            "Unable to retrieve invoice",
            500,
        )


@billing_bp.route(
    "/outstanding",
    methods=["GET"],
)
@authentication_required
@hospital_access_required
def outstanding_balances():
    try:
        if (
            _is_patient()
            or (
                _has_patient_self_access()
                and not _has_hospital_financial_access()
            )
        ):
            # Without financial staff permission, a linked patient
            # context can see only its own outstanding invoices.
            result = _outstanding_patient_invoices()
        else:
            _require_invoice_read_access()

            result = BillingService.outstanding_balances(
                g.current_hospital_id,
                patient_id=request.args.get("patient_id"),
            )

        return _success(
            result,
            "Outstanding balances retrieved successfully",
        )

    except PermissionError as error:
        return _error(error, 403)

    except (ValueError, InvalidOperation) as error:
        return _error(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve outstanding balances"
        )

        return _error(
            "Unable to retrieve outstanding balances",
            500,
        )


@billing_bp.route(
    "/invoices/<invoice_id>/cancel",
    methods=["PATCH"],
)
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def cancel_invoice(invoice_id):
    if _is_patient():
        return _error(
            "Patients cannot cancel invoices.",
            403,
        )

    try:
        invoice = BillingService.cancel_invoice(
            g.current_hospital_id,
            invoice_id,
        )

        return _success(
            invoice,
            "Invoice cancelled successfully",
        )

    except ValueError as error:
        status = (
            404
            if str(error) == "Invoice not found"
            else 400
        )

        return _error(error, status)

    except Exception:
        current_app.logger.exception(
            "Unable to cancel invoice"
        )

        return _error(
            "Unable to cancel invoice",
            500,
        )
