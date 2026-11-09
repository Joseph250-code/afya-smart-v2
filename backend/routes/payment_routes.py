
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


payment_bp = Blueprint(
    "payments",
    __name__,
)


def success(data, message="Request completed successfully", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data,
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "message": str(message),
    }), status


def current_hospital():
    return getattr(g, "current_hospital_id", None)


def current_user():
    user_id = getattr(g, "current_user_id", None)

    if user_id:
        return user_id

    user = getattr(g, "current_user", None)

    if isinstance(user, dict):
        return user.get("id")

    if user:
        return getattr(user, "id", None)

    return None


def extract_role_code(membership):
    if not membership:
        return None

    if isinstance(membership, dict):
        role_code = membership.get("role_code")

        if role_code:
            return role_code

        role = membership.get("role")

        if isinstance(role, dict):
            return role.get("code")

        if isinstance(role, str):
            return role

    role_code = getattr(membership, "role_code", None)

    if role_code:
        return role_code

    role = getattr(membership, "role", None)

    if isinstance(role, dict):
        return role.get("code")

    if isinstance(role, str):
        return role

    return getattr(role, "code", None) if role else None


def has_hospital_financial_access():
    """Use the verified permission context, not a hospital-admin-only shortcut."""
    memberships = getattr(g, "current_memberships", []) or []

    role_ids = list({
        item.get("role_id")
        for item in memberships
        if isinstance(item, dict) and item.get("role_id")
    })

    if not role_ids:
        return False

    response = (
        get_supabase_admin()
        .table("roles")
        .select("id,code")
        .in_("id", role_ids)
        .execute()
    )

    codes = {
        str(item.get("code", "")).strip().lower()
        for item in (response.data or [])
    }

    if "hospital_admin" in codes:
        return True

    if codes and codes.issubset({"patient"}):
        return False

    permissions = getattr(g, "current_permissions", set()) or set()

    return bool({
        "payments.view",
        "payments.manage",
    } & set(permissions))


def request_data():
    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        raise ValueError(
            "Request body must be a valid JSON object"
        )

    return data


def require_identity():
    if not current_user():
        return failure(
            "Authenticated user could not be identified",
            401,
        )

    if not current_hospital():
        return failure(
            "Hospital context is missing",
            403,
        )

    return None


# ============================================================
# PATIENT PAYMENT ENDPOINTS
# ============================================================

@payment_bp.post("/mine")
@authentication_required
@hospital_access_required
@permission_required("payments.initiate")
def create_my_payment():
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        data = request_data()

        supplied_patient = data.get("patient_profile_id")

        if (
            supplied_patient
            and str(supplied_patient) != str(current_user())
        ):
            return failure(
                "You can only create payments for your own account",
                403,
            )

        payment_method = (
            data.get("method")
            or data.get("payment_method")
        )

        if not payment_method:
            return failure(
                "Payment method is required",
                400,
            )

        data["method"] = payment_method
        data["payment_method"] = payment_method
        data["patient_profile_id"] = current_user()

        payment = PaymentService.create_payment(
            current_hospital(),
            current_user(),
            data,
        )

        if str(payment.get("patient_profile_id")) != str(current_user()):
            current_app.logger.error(
                "Patient payment ownership validation failed"
            )
            return failure(
                "Unable to create payment",
                500,
            )

        return success(
            payment,
            "Payment created",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create patient payment"
        )
        return failure(
            "Unable to create payment",
            500,
        )


@payment_bp.get("/mine")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def list_my_payments():
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        rows = PaymentService.list_payments(
            current_hospital(),
            patient_profile_id=current_user(),
            payment_status=request.args.get("payment_status"),
            limit=request.args.get("limit", 100),
        )

        return success(
            rows,
            "Your payments retrieved successfully",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient payments"
        )
        return failure(
            "Unable to retrieve your payments",
            500,
        )


@payment_bp.get("/mine/<payment_id>")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def get_my_payment(payment_id):
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        payment = PaymentService.get_payment(
            current_hospital(),
            payment_id,
        )

        if str(payment.get("patient_profile_id")) != str(current_user()):
            return failure(
                "Payment not found",
                404,
            )

        return success(payment)

    except ValueError:
        return failure(
            "Payment not found",
            404,
        )

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient payment"
        )
        return failure(
            "Unable to retrieve payment",
            500,
        )


@payment_bp.post("/mine/<payment_id>/mpesa/stk-push")
@authentication_required
@hospital_access_required
@permission_required("payments.initiate")
def initiate_my_stk_push(payment_id):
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
        )

        return success(
            result,
            "M-Pesa payment prompt initiated",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to initiate patient M-Pesa STK Push"
        )
        return failure(
            "Unable to initiate M-Pesa payment",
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
            "Payment created",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create staff payment"
        )
        return failure(
            "Unable to create payment",
            500,
        )


@payment_bp.get("/", strict_slashes=False)
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def list_payments():
    try:
        identity_error = require_identity()

        if identity_error:
            return identity_error

        patient_profile_id = request.args.get("patient_profile_id")

        if not has_hospital_financial_access():
            patient_profile_id = current_user()

        rows = PaymentService.list_payments(
            current_hospital(),
            patient_profile_id=patient_profile_id,
            payment_status=request.args.get("payment_status"),
            limit=request.args.get("limit", 100),
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve hospital payments"
        )
        return failure(
            "Unable to retrieve payments",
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
            if str(payment.get("patient_profile_id")) != str(current_user()):
                return failure(
                    "Payment not found",
                    404,
                )

        return success(payment)

    except ValueError:
        return failure(
            "Payment not found",
            404,
        )

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve payment"
        )
        return failure(
            "Unable to retrieve payment",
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
            "M-Pesa payment prompt initiated",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to initiate staff M-Pesa STK Push"
        )
        return failure(
            "Unable to initiate M-Pesa payment",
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

    received_token = request.args.get("token", "")

    if not configured_token or not hmac.compare_digest(
        str(configured_token),
        str(received_token),
    ):
        return failure(
            "Unauthorized callback",
            401,
        )

    callback = request.get_json(silent=True)

    if not isinstance(callback, dict):
        return failure(
            "Invalid callback payload",
            400,
        )

    try:
        result = PaymentService.process_mpesa_callback(callback)

        return jsonify({
            "ResultCode": 0,
            "ResultDesc": result.get(
                "message",
                "Callback processed",
            ),
        }), 200

    except ValueError as error:
        current_app.logger.warning(
            "M-Pesa callback rejected: %s",
            error,
        )

        return jsonify({
            "ResultCode": 1,
            "ResultDesc": "Callback could not be processed",
        }), 200

    except Exception:
        current_app.logger.exception(
            "M-Pesa callback processing failed"
        )

        return jsonify({
            "ResultCode": 1,
            "ResultDesc": "Internal callback processing error",
        }), 200


# ============================================================
# CASH, EXTERNAL PAYMENTS AND REFUNDS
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
            "Cash payment confirmed",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to confirm cash payment"
        )
        return failure(
            "Unable to confirm cash payment",
            500,
        )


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
            "External payment reference recorded",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to record external payment"
        )
        return failure(
            "Unable to record external payment",
            500,
        )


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
            "Refund requested",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to request refund"
        )
        return failure(
            "Unable to request refund",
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
            "Refund updated",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to process refund"
        )
        return failure(
            "Unable to update refund",
            500,
        )
