from decimal import Decimal, InvalidOperation

from flask import Blueprint, jsonify, request, g

from ..services.billing_service import BillingService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


billing_bp = Blueprint(
    "billing",
    __name__,
    url_prefix="/api/billing"
)


def _user_id():
    for attribute in ("current_user_id", "user_id"):
        value = getattr(g, attribute, None)

        if value:
            return value

    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        return user.get("id") or user.get("profile_id")

    if user:
        return getattr(user, "id", None) or getattr(user, "profile_id", None)

    return None


def _role_code():
    membership = getattr(g, "current_membership", None)

    if isinstance(membership, dict):
        role = membership.get("role")

    else:
        role = getattr(membership, "role", None)

    if isinstance(role, dict):
        return role.get("code")

    if isinstance(role, str):
        return role

    return getattr(role, "code", None)


def _error(message, status=400):
    return jsonify({
        "success": False,
        "error": str(message)
    }), status


def _success(data, message="Success", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def _request_data():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ValueError("Request body must be a valid JSON object")

    return data


def _require_user():
    user_id = _user_id()

    if not user_id:
        raise PermissionError("Authenticated user could not be identified")

    return user_id


def _limit(default=100, maximum=500):
    try:
        value = int(request.args.get("limit", default))

    except (TypeError, ValueError):
        raise ValueError("Limit must be a valid integer")

    if value < 1 or value > maximum:
        raise ValueError(f"Limit must be between 1 and {maximum}")

    return value


def _patient_invoices():
    return BillingService.get_patient_invoices(
        g.current_hospital_id,
        _require_user(),
        _limit()
    )


def _outstanding_patient_invoices():
    invoices = _patient_invoices()

    outstanding = [
        invoice
        for invoice in invoices
        if invoice.get("invoice_status") in {
            "issued",
            "partially_paid",
            "overdue"
        }
    ]

    total = sum(
        (
            Decimal(str(invoice.get("balance_due", 0)))
            for invoice in outstanding
        ),
        Decimal("0.00")
    )

    return {
        "invoices": outstanding,
        "count": len(outstanding),
        "total_outstanding": float(total),
        "currency": "KES"
    }


@billing_bp.route("/invoices", methods=["POST"])
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def create_invoice():
    try:
        invoice = BillingService.create_invoice(
            g.current_hospital_id,
            _require_user(),
            _request_data()
        )

        return _success(
            invoice,
            "Invoice created and issued successfully",
            201
        )

    except PermissionError as error:
        return _error(error, 401)

    except ValueError as error:
        return _error(error)

    except Exception:
        return _error("Unable to create invoice", 500)


@billing_bp.route("/invoices", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def list_invoices():
    try:
        if _role_code() == "patient":
            invoices = _patient_invoices()

        else:
            invoices = BillingService.list_invoices(
                g.current_hospital_id,
                patient_id=request.args.get("patient_id"),
                invoice_status=request.args.get("status"),
                limit=_limit()
            )

        return _success({
            "invoices": invoices,
            "count": len(invoices)
        }, "Invoices retrieved successfully")

    except PermissionError as error:
        return _error(error, 401)

    except ValueError as error:
        return _error(error)

    except Exception:
        return _error("Unable to retrieve invoices", 500)


@billing_bp.route("/invoices/mine", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def my_invoices():
    try:
        invoices = _patient_invoices()

        return _success({
            "invoices": invoices,
            "count": len(invoices)
        }, "Your invoices retrieved successfully")

    except PermissionError as error:
        return _error(error, 401)

    except ValueError as error:
        return _error(error)

    except Exception:
        return _error("Unable to retrieve your invoices", 500)


@billing_bp.route("/invoices/<invoice_id>", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def get_invoice(invoice_id):
    try:
        invoice = BillingService.get_invoice(
            g.current_hospital_id,
            invoice_id
        )

        if not invoice:
            return _error("Invoice not found", 404)

        if _role_code() == "patient":
            user_id = _require_user()
            patient = invoice.get("patients") or {}

            if str(patient.get("profile_id")) != str(user_id):
                return _error("Invoice not found", 404)

        return _success(
            invoice,
            "Invoice retrieved successfully"
        )

    except PermissionError as error:
        return _error(error, 401)

    except ValueError as error:
        status = 404 if str(error) == "Invoice not found" else 400
        return _error(error, status)

    except Exception:
        return _error("Unable to retrieve invoice", 500)


@billing_bp.route("/outstanding", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def outstanding_balances():
    try:
        if _role_code() == "patient":
            result = _outstanding_patient_invoices()

        else:
            result = BillingService.outstanding_balances(
                g.current_hospital_id,
                patient_id=request.args.get("patient_id")
            )

        return _success(
            result,
            "Outstanding balances retrieved successfully"
        )

    except PermissionError as error:
        return _error(error, 401)

    except (ValueError, InvalidOperation) as error:
        return _error(error)

    except Exception:
        return _error("Unable to retrieve outstanding balances", 500)


@billing_bp.route("/invoices/<invoice_id>/cancel", methods=["PATCH"])
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def cancel_invoice(invoice_id):
    try:
        invoice = BillingService.cancel_invoice(
            g.current_hospital_id,
            invoice_id
        )

        return _success(
            invoice,
            "Invoice cancelled successfully"
        )

    except ValueError as error:
        status = 404 if str(error) == "Invoice not found" else 400
        return _error(error, status)

    except Exception:
        return _error("Unable to cancel invoice", 500)
