
import hmac

from flask import (
    Blueprint,
    jsonify,
    request,
    g,
    current_app
)

from ..services.payment_service import PaymentService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


payment_bp = Blueprint(
    "payments",
    __name__,
    url_prefix="/api/payments"
)


def success(data, message="Request completed successfully", status=200):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "message": str(message)
    }), status


def current_hospital():
    return g.current_hospital_id


def current_user():
    return g.current_user_id


@payment_bp.post("/mine")
@authentication_required
@hospital_access_required
@permission_required("payments.initiate")
def create_my_payment():
    try:
        data = request.get_json(silent=True) or {}
        data["patient_profile_id"] = current_user()

        payment = PaymentService.create_payment(
            current_hospital(),
            current_user(),
            data
        )

        if payment.get("patient_profile_id") != current_user():
            return failure(
                "You can only create payments for your own account",
                403
            )

        return success(
            payment,
            "Payment created",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create patient payment"
        )
        return failure(
            "Unable to create payment",
            500
        )


@payment_bp.get("/mine")
@authentication_required
@hospital_access_required
@permission_required("payments.initiate")
def list_my_payments():
    try:
        rows = PaymentService.list_payments(
            current_hospital(),
            patient_profile_id=current_user(),
            payment_status=request.args.get("payment_status"),
            limit=request.args.get("limit", 100)
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient payments"
        )
        return failure(
            "Unable to retrieve your payments",
            500
        )


@payment_bp.get("/mine/<payment_id>")
@authentication_required
@hospital_access_required
@permission_required("payments.initiate")
def get_my_payment(payment_id):
    try:
        payment = PaymentService.get_payment(
            current_hospital(),
            payment_id
        )

        if payment.get("patient_profile_id") != current_user():
            return failure(
                "You are not authorized to view this payment",
                403
            )

        return success(payment)

    except ValueError as error:
        return failure(error, 404)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve patient payment"
        )
        return failure(
            "Unable to retrieve payment",
            500
        )


@payment_bp.post("/mine/<payment_id>/mpesa/stk-push")
@authentication_required
@hospital_access_required
@permission_required("payments.initiate")
def initiate_my_stk_push(payment_id):
    try:
        data = request.get_json(silent=True) or {}

        result = PaymentService.initiate_stk_push(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("phone_number")
        )

        return success(
            result,
            "M-Pesa payment prompt initiated"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to initiate patient M-Pesa STK Push"
        )
        return failure(
            "Unable to initiate M-Pesa payment",
            500
        )


@payment_bp.post("")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def create_payment():
    try:
        payment = PaymentService.create_payment(
            current_hospital(),
            current_user(),
            request.get_json(silent=True) or {}
        )

        return success(
            payment,
            "Payment created",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create payment"
        )
        return failure(
            "Unable to create payment",
            500
        )


@payment_bp.get("")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def list_payments():
    try:
        rows = PaymentService.list_payments(
            current_hospital(),
            patient_profile_id=request.args.get(
                "patient_profile_id"
            ),
            payment_status=request.args.get(
                "payment_status"
            ),
            limit=request.args.get("limit", 100)
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve payments"
        )
        return failure(
            "Unable to retrieve payments",
            500
        )


@payment_bp.get("/<payment_id>")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def get_payment(payment_id):
    try:
        payment = PaymentService.get_payment(
            current_hospital(),
            payment_id
        )

        return success(payment)

    except ValueError as error:
        return failure(error, 404)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve payment"
        )
        return failure(
            "Unable to retrieve payment",
            500
        )


@payment_bp.post("/<payment_id>/mpesa/stk-push")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def initiate_stk_push(payment_id):
    try:
        data = request.get_json(silent=True) or {}

        result = PaymentService.initiate_stk_push(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("phone_number")
        )

        return success(
            result,
            "M-Pesa payment prompt initiated"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to initiate staff M-Pesa STK Push"
        )
        return failure(
            "Unable to initiate M-Pesa payment",
            500
        )


@payment_bp.post("/mpesa/callback")
def mpesa_callback():
    configured_token = current_app.config.get(
        "MPESA_CALLBACK_TOKEN"
    )

    received_token = request.args.get("token", "")

    if not configured_token or not hmac.compare_digest(
        str(configured_token),
        str(received_token)
    ):
        return failure(
            "Unauthorized callback",
            401
        )

    callback = request.get_json(silent=True) or {}

    try:
        result = PaymentService.process_mpesa_callback(
            callback
        )

        return jsonify({
            "ResultCode": 0,
            "ResultDesc": result["message"]
        }), 200

    except ValueError as error:
        current_app.logger.warning(
            "M-Pesa callback rejected: %s",
            error
        )

        return jsonify({
            "ResultCode": 1,
            "ResultDesc": "Callback could not be processed"
        }), 200

    except Exception:
        current_app.logger.exception(
            "M-Pesa callback processing failed"
        )

        return jsonify({
            "ResultCode": 1,
            "ResultDesc": "Internal callback processing error"
        }), 200


@payment_bp.post("/<payment_id>/cash/confirm")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def confirm_cash_payment(payment_id):
    try:
        data = request.get_json(silent=True) or {}

        result = PaymentService.confirm_cash_payment(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("reference")
        )

        return success(
            result,
            "Cash payment confirmed"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to confirm cash payment"
        )
        return failure(
            "Unable to confirm cash payment",
            500
        )


@payment_bp.post("/<payment_id>/external-reference")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def record_external_payment(payment_id):
    try:
        data = request.get_json(silent=True) or {}

        result = PaymentService.record_external_payment(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("provider_reference")
        )

        return success(
            result,
            "External payment reference recorded",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to record external payment"
        )
        return failure(
            "Unable to record external payment",
            500
        )


@payment_bp.post("/<payment_id>/refunds")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def request_refund(payment_id):
    try:
        data = request.get_json(silent=True) or {}

        refund = PaymentService.request_refund(
            current_hospital(),
            current_user(),
            payment_id,
            data.get("amount"),
            data.get("reason")
        )

        return success(
            refund,
            "Refund requested",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to request refund"
        )
        return failure(
            "Unable to request refund",
            500
        )


@payment_bp.patch("/refunds/<refund_id>")
@authentication_required
@hospital_access_required
@permission_required("payments.manage")
def process_refund(refund_id):
    try:
        data = request.get_json(silent=True) or {}

        result = PaymentService.process_refund(
            current_hospital(),
            current_user(),
            refund_id,
            data.get("decision"),
            data.get("provider_reference")
        )

        return success(
            result,
            "Refund updated"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to process refund"
        )
        return failure(
            "Unable to process refund",
            500
        )
