
import hmac

from flask import (
    Blueprint,
    jsonify,
    request,
    g,
    current_app,
)

from ..services.payment_service import PaymentService
from ..extensions import get_supabase_admin
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


payment_bp = Blueprint("payments", __name__)


def success(
    data,
    message="Request completed successfully",
    status=200,
):
    return jsonify({
        "success": True,
        "message": message,
        "data": data,
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "message": str(message),
        "data": None,
    }), status


def current_hospital():
    return getattr(g, "current_hospital_id", None)


def current_user():
    user_id = getattr(g, "current_user_id", None)

    if user_id:
        return user_id

    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        return user.get("id") or user.get("profile_id")

    if user:
        return (
            getattr(user, "id", None)
            or getattr(user, "profile_id", None)
        )

    return None


def is_patient_access():
    return (
        str(getattr(g, "current_access_type", "")).strip().lower()
        == "patient"
    )


def has_hospital_financial_access():
    """
    Determine whether the current user can view hospital-wide
    payment records.

    Patient access is always restricted to the current patient's
    own payments.
    """

    if is_patient_access():
        return False

    memberships = getattr(
        g,
        "current_memberships",
        [],
    ) or []

    role_ids = list({
        item.get("role_id")
        for item in memberships
        if isinstance(item, dict) and item.get("role_id")
    })

    if not role_ids:
        return False

    supabase = get_supabase_admin()

    if supabase is None:
        return False

    response = (
        supabase
        .table("roles")
        .select("id,code")
        .in_("id", role_ids)
        .execute()
    )

    codes = {
        str(item.get("code", "")).strip().lower()
        for item in (response.data or [])
        if item.get("code")
    }

    if "hospital_admin" in codes:
        return True

    permissions = getattr(
        g,
        "current_permissions",
        set(),
    ) or set()

    if not isinstance(permissions, (set, list, tuple)):
        permissions = set()

    return bool({
        "payments.view",
        "payments.manage",
    } & set(permissions))


def request_data():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ValueError(
            "Request body must be a valid JSON object."
        )

    return data


def require_identity():
    if not current_user():
        return failure(
            "Authenticated user could not be identified.",
            401,
        )

    if not current_hospital():
        return failure(
            "Hospital context is missing.",
            403,
        )

    return None


def require_patient_identity():
    """
    Patient endpoints use authenticated patient access instead
    of staff permission decorators.

    This prevents staff-only permission checks from blocking
    patients while ensuring that staff cannot use patient-only
    endpoints as a substitute for their staff permissions.
    """

    identity_error = require_identity()

    if identity_error:
        return identity_error

    if not is_patient_access():
        return failure(
            "This endpoint requires patient access.",
            403,
        )

    return None


def _payment_owned_by_current_user(payment):
    if not isinstance(payment, dict):
        return False

    user_id = current_user()

    if not user_id:
        return False

    return (
        str(payment.get("patient_profile_id"))
        == str(user_id)
    )


def _list_payments_for_current_access():
    """
    Return payment history according to the authenticated
    user's access level.

    Hospital financial staff can view hospital-wide payments.
    Patient access is restricted to the authenticated patient's
    own payment records.
    """

    identity_error = require_identity()

    if identity_error:
        return identity_error

    patient_profile_id = request.args.get(
        "patient_profile_id"
    )

    if not has_hospital_financial_access():
        # Never trust a patient ID supplied by the browser.
        patient_profile_id = current_user()

    rows = PaymentService.list_payments(
        current_hospital(),
        patient_profile_id=patient_profile_id,
        payment_status=request.args.get(
            "payment_status"
        ),
        limit=request.args.get("limit", 100),
    )

    return success(
        rows,
        "Payments retrieved successfully.",
    )


# ============================================================
# PATIENT PAYMENT ENDPOINTS
# ============================================================

@payment_bp.post("/mine")
@authentication_required
@hospital_access_required
def create_my_payment():
    try:
        identity_error = require_patient_identity()

        if identity_error:
            return identity_error

        data = request_data()

        supplied_patient = data.get(
            "patient_profile_id"
        )

        if (
            supplied_patient
            and str(supplied_patient) != str(current_user())
        ):
            return failure(
                "You can only create payments for your own account.",
                403,
            )

        payment_method = (
            data.get("method")
            or data.get("payment_method")
        )

        if not payment_method:
            return failure(
                "Payment method is required.",
                400,
            )

        data["method"] = payment_method
        data["payment_method"] = payment_method

        # Never accept a patient identity supplied by the browser.
        data["patient_profile_id"] = current_user()

        payment = PaymentService.create_payment(
            current_hospital(),
            current_user(),
            data,
        )

        if not _payment_owned_by_current_user(payment):
            current_app.logger.error(
                "Patient payment ownership validation failed."
            )

            return failure(
                "Unable to create payment.",
                500,
            )

        return success(
            payment,
            "Payment created successfully.",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create patient payment."
        )

        return failure(
            "Unable to create payment.",
            500,
        )


@payment_bp.get("/mine")
@authentication_required
@hospital_access_required
def list_my_payments():
    try:
        identity_error = require_patient_identity()

        if identity_error:
            return identity_error

        rows = PaymentService.list_payments(
            current_hospital(),
            patient_profile_id=current_user(),
            payment_status=request.args.get(
                "payment_status"
            ),
            limit=request.args.get("limit", 100),
        )

        return success(
            rows,
            "Your payments retrieved successfully.",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient payments."
        )

        return failure(
            "Unable to retrieve your payments.",
            500,
        )


@payment_bp.get("/mine/<payment_id>")
@authentication_required
@hospital_access_required
def get_my_payment(payment_id):
    try:
        identity_error = require_patient_identity()

        if identity_error:
            return identity_error

        payment = PaymentService.get_payment(
            current_hospital(),
            payment_id,
        )

        if not _payment_owned_by_current_user(payment):
            return failure(
                "Payment not found.",
                404,
            )

        return success(
            payment,
            "Payment retrieved successfully.",
        )

    except ValueError as error:
        if str(error) == "Payment not found.":
            return failure(
                "Payment not found.",
                404,
            )

        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient payment."
        )

        return failure(
            "Unable to retrieve payment.",
            500,
        )


@payment_bp.post("/mine/<payment_id>/mpesa/stk-push")
@authentication_required
@hospital_access_required
def initiate_my_stk_push(payment_id):
    try:
        identity_error = require_patient_identity()

        if identity_error:
            return identity_error

        data = request_data()

        result = PaymentService.initiate_stk_push(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("phone_number"),
            initiated_by_staff=False,
        )

        return success(
            result,
            "M-Pesa payment prompt initiated.",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to initiate patient M-Pesa STK Push."
        )

        return failure(
            "Unable to initiate M-Pesa payment.",
            500,
        )


# ============================================================
# STAFF PAYMENT ENDPOINTS
# ============================================================

@payment_bp.post("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def create_payment():
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        payment = PaymentService.create_staff_payment(
            current_hospital(),
            current_user(),
            request_data(),
        )

        return success(
            payment,
            "Payment created successfully.",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create staff payment."
        )

        return failure(
            "Unable to create payment.",
            500,
        )


@payment_bp.get("/history")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def payment_history():
    try:
        return _list_payments_for_current_access()

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve payment history."
        )

        return failure(
            "Unable to retrieve payment history.",
            500,
        )


@payment_bp.get("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def list_payments():
    try:
        return _list_payments_for_current_access()

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve hospital payments."
        )

        return failure(
            "Unable to retrieve payments.",
            500,
        )


@payment_bp.get("/<payment_id>")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def get_payment(payment_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        payment = PaymentService.get_payment(
            current_hospital(),
            payment_id,
        )

        if not has_hospital_financial_access():
            if not _payment_owned_by_current_user(payment):
                return failure(
                    "Payment not found.",
                    404,
                )

        return success(
            payment,
            "Payment retrieved successfully.",
        )

    except ValueError as error:
        if str(error) == "Payment not found.":
            return failure(
                "Payment not found.",
                404,
            )

        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve payment."
        )

        return failure(
            "Unable to retrieve payment.",
            500,
        )


@payment_bp.post("/<payment_id>/mpesa/stk-push")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def initiate_stk_push(payment_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        data = request_data()

        result = PaymentService.initiate_stk_push(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("phone_number"),
            initiated_by_staff=True,
        )

        return success(
            result,
            "M-Pesa payment prompt initiated.",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to initiate staff M-Pesa STK Push."
        )

        return failure(
            "Unable to initiate M-Pesa payment.",
            500,
        )


# ============================================================
# M-PESA CALLBACK
# ============================================================

@payment_bp.post("/mpesa/callback")
def mpesa_callback():
    configured_token = current_app.config.get(
        "MPESA_CALLBACK_TOKEN"
    )

    received_token = request.args.get(
        "token",
        "",
    )

    if (
        not configured_token
        or not received_token
        or not hmac.compare_digest(
            str(configured_token),
            str(received_token),
        )
    ):
        return failure(
            "Unauthorized callback.",
            401,
        )

    callback = request.get_json(silent=True)

    if not isinstance(callback, dict):
        return failure(
            "Invalid callback payload.",
            400,
        )

    try:
        result = PaymentService.process_mpesa_callback(
            callback
        )

        return jsonify({
            "ResultCode": 0,
            "ResultDesc": result.get(
                "message",
                "Callback processed.",
            ),
        }), 200

    except ValueError as error:
        current_app.logger.warning(
            "M-Pesa callback rejected: %s",
            error,
        )

        return jsonify({
            "ResultCode": 1,
            "ResultDesc": "Callback could not be processed.",
        }), 200

    except Exception:
        current_app.logger.exception(
            "M-Pesa callback processing failed."
        )

        return jsonify({
            "ResultCode": 1,
            "ResultDesc": "Internal callback processing error.",
        }), 200


# ============================================================
# CASH PAYMENT CONFIRMATION
# ============================================================

@payment_bp.post("/<payment_id>/cash/confirm")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def confirm_cash_payment(payment_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        data = request_data()

        result = PaymentService.confirm_cash_payment(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("reference"),
        )

        return success(
            result,
            "Cash payment confirmed and recorded.",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to confirm cash payment."
        )

        return failure(
            "Unable to confirm cash payment.",
            500,
        )


# ============================================================
# BANK TRANSFER AND CARD REFERENCES
# ============================================================

@payment_bp.post("/<payment_id>/external-reference")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def record_external_payment(payment_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        data = request_data()

        result = PaymentService.record_external_payment(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("provider_reference"),
        )

        return success(
            result,
            (
                "External payment reference recorded. "
                "Payment remains unverified."
            ),
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to record external payment."
        )

        return failure(
            "Unable to record external payment.",
            500,
        )


# ============================================================
# REFUNDS
# ============================================================

@payment_bp.post("/<payment_id>/refunds")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def request_refund(payment_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        data = request_data()

        refund = PaymentService.request_refund(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("amount"),
            data.get("reason"),
        )

        return success(
            refund,
            "Refund requested.",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to request refund."
        )

        return failure(
            "Unable to request refund.",
            500,
        )


@payment_bp.patch("/refunds/<refund_id>")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def process_refund(refund_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        data = request_data()

        result = PaymentService.process_refund(
            current_hospital(),
            current_user(),
            refund_id,
            data.get("decision"),
            data.get("provider_reference"),
        )

        return success(
            result,
            "Refund updated.",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to process refund."
        )

        return failure(
            "Unable to update refund.",
            500,
        )
