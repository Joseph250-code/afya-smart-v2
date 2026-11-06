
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
    if getattr(g, "current_user_id", None):
        return g.current_user_id

    if getattr(g, "user_id", None):
        return g.user_id

    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        return user.get("id") or user.get("profile_id")

    if user:
        return getattr(user, "id", None)

    return None


def _role_code():
    membership = getattr(g, "current_membership", None)

    if isinstance(membership, dict):
        role = membership.get("role")

        if isinstance(role, dict):
            return role.get("code")

        if isinstance(role, str):
            return role

    return None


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


@billing_bp.route("/invoices", methods=["POST"])
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def create_invoice():
    try:
        user_id = _user_id()

        if not user_id:
            return _error("Authenticated user could not be identified", 401)

        invoice = BillingService.create_invoice(
            g.current_hospital_id,
            user_id,
            _request_data()
        )

        return _success(
            invoice,
            "Invoice created and issued successfully",
            201
        )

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
        role_code = _role_code()

        if role_code == "patient":
            invoices = BillingService.get_patient_invoices(
                g.current_hospital_id,
                _user_id(),
                request.args.get("limit", 100)
            )
        else:
            invoices = BillingService.list_invoices(
                g.current_hospital_id,
                patient_id=request.args.get("patient_id"),
                invoice_status=request.args.get("status"),
                limit=request.args.get("limit", 100)
            )

        return _success({
            "invoices": invoices,
            "count": len(invoices)
        }, "Invoices retrieved successfully")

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
        invoices = BillingService.get_patient_invoices(
            g.current_hospital_id,
            _user_id(),
            request.args.get("limit", 100)
        )

        return _success({
            "invoices": invoices,
            "count": len(invoices)
        }, "Your invoices retrieved successfully")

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

        if _role_code() == "patient":
            patient = invoice.get("patients") or {}

            if str(patient.get("profile_id")) != str(_user_id()):
                return _error("Invoice not found", 404)

        return _success(
            invoice,
            "Invoice retrieved successfully"
        )

    except ValueError as error:
        return _error(error, 404 if str(error) == "Invoice not found" else 400)

    except Exception:
        return _error("Unable to retrieve invoice", 500)


@billing_bp.route("/outstanding", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def outstanding_balances():
    try:
        if _role_code() == "patient":
            patient_invoices = BillingService.get_patient_invoices(
                g.current_hospital_id,
                _user_id(),
                500
            )

            result = {
                "invoices": [
                    invoice for invoice in patient_invoices
                    if invoice.get("invoice_status") in {
                        "issued",
                        "partially_paid",
                        "overdue"
                    }
                ]
            }

            from decimal import Decimal

            result["count"] = len(result["invoices"])
            result["total_outstanding"] = float(
                sum(
                    (
                        Decimal(str(invoice.get("balance_due", 0)))
                        for invoice in result["invoices"]
                    ),
                    Decimal("0.00")
                )
            )
            result["currency"] = "KES"

        else:
            result = BillingService.outstanding_balances(
                g.current_hospital_id,
                patient_id=request.args.get("patient_id")
            )

        return _success(
            result,
            "Outstanding balances retrieved successfully"
        )

    except ValueError as error:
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
        return _error(error)

    except Exception:
        return _error("Unable to cancel invoice", 500)
