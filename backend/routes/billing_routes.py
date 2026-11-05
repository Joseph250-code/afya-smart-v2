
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
        return user.get("id")

    if user:
        return getattr(user, "id", None)

    return None


def _response_error(error):
    return jsonify({"error": str(error)}), 400


@billing_bp.route("/invoices", methods=["POST"])
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def create_invoice():
    try:
        invoice = BillingService.create_invoice(
            g.current_hospital_id,
            _user_id(),
            request.get_json(silent=True) or {}
        )

        return jsonify({
            "message": "Invoice created and issued",
            "invoice": invoice
        }), 201

    except ValueError as error:
        return _response_error(error)


@billing_bp.route("/invoices", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def list_invoices():
    try:
        invoices = BillingService.list_invoices(
            g.current_hospital_id,
            patient_id=request.args.get("patient_id"),
            invoice_status=request.args.get("status"),
            limit=request.args.get("limit", 100)
        )

        return jsonify({
            "invoices": invoices,
            "count": len(invoices)
        }), 200

    except ValueError as error:
        return _response_error(error)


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

        return jsonify({
            "invoices": invoices,
            "count": len(invoices)
        }), 200

    except ValueError as error:
        return _response_error(error)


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

        memberships = getattr(g, "current_memberships", []) or []
        current_membership = getattr(g, "current_membership", None)
        role_code = None

        if isinstance(current_membership, dict):
            role = current_membership.get("role")
            role_code = role.get("code") if isinstance(role, dict) else None

        if role_code == "patient":
            patient = invoice.get("patients") or {}

            if patient.get("profile_id") != _user_id():
                return jsonify({"error": "Invoice not found"}), 404

        return jsonify({"invoice": invoice}), 200

    except ValueError as error:
        return _response_error(error)


@billing_bp.route("/outstanding", methods=["GET"])
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def outstanding_balances():
    try:
        result = BillingService.outstanding_balances(
            g.current_hospital_id,
            patient_id=request.args.get("patient_id")
        )

        return jsonify(result), 200

    except ValueError as error:
        return _response_error(error)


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

        return jsonify({
            "message": "Invoice cancelled",
            "invoice": invoice
        }), 200

    except ValueError as error:
        return _response_error(error)
