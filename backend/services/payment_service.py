import base64
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

import requests
from flask import current_app

from ..extensions import get_supabase_admin


class PaymentService:

    ALLOWED_METHODS = {
        "mpesa",
        "cash",
        "bank_transfer",
        "card",
    }

    ALLOWED_STATUSES = {
        "pending",
        "processing",
        "paid",
        "failed",
        "cancelled",
        "partially_refunded",
        "refunded",
        "reversed",
        "expired",
    }

    OPEN_INVOICE_STATUSES = {
        "issued",
        "partially_paid",
    }

    REFUND_COMMITTED_STATUSES = {
        "requested",
        "processing",
        "completed",
    }

    MAX_PAYMENT_AMOUNT = Decimal("10000000.00")

    @staticmethod
    def _client():
        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Payment database is unavailable."
            )

        return client

    @staticmethod
    def _single(response):
        if not response or not response.data:
            return None

        if isinstance(response.data, list):
            return response.data[0] if response.data else None

        return response.data

    @staticmethod
    def _amount(value):
        try:
            amount = Decimal(str(value)).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )

        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Invalid payment amount.")

        if not amount.is_finite() or amount <= 0:
            raise ValueError(
                "Payment amount must be positive."
            )

        if amount > PaymentService.MAX_PAYMENT_AMOUNT:
            raise ValueError(
                "Payment amount exceeds the allowed limit."
            )

        return amount

    @staticmethod
    def _required(data, field):
        if not isinstance(data, dict):
            raise ValueError("Invalid request data.")

        value = data.get(field)

        if value is None or str(value).strip() == "":
            raise ValueError(f"{field} is required.")

        return str(value).strip()

    @staticmethod
    def _environment():
        environment = current_app.config.get(
            "MPESA_ENVIRONMENT"
        )

        if environment not in {"sandbox", "production"}:
            raise ValueError(
                "Invalid M-Pesa environment."
            )

        return environment

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _decimal(value, error_message):
        try:
            result = Decimal(str(value)).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP,
            )

        except (InvalidOperation, TypeError, ValueError):
            raise ValueError(error_message)

        if not result.is_finite():
            raise ValueError(error_message)

        return result

    @staticmethod
    def _payment(hospital_id, payment_id):
        response = (
            PaymentService._client()
            .table("payments")
            .select("*")
            .eq("id", payment_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        payment = PaymentService._single(response)

        if not payment:
            raise ValueError("Payment not found.")

        return payment

    @staticmethod
    def _invoice(hospital_id, invoice_id):
        response = (
            PaymentService._client()
            .table("invoices")
            .select(
                "*, patients(id, profile_id, hospital_id)"
            )
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice = PaymentService._single(response)

        if not invoice:
            raise ValueError("Invoice not found.")

        patient = invoice.get("patients")

        if isinstance(patient, list):
            patient = patient[0] if patient else None

        if not isinstance(patient, dict):
            raise ValueError(
                "Invoice patient record was not found."
            )

        if str(patient.get("hospital_id")) != str(hospital_id):
            raise ValueError(
                "Invoice patient does not belong to this hospital."
            )

        if not patient.get("profile_id"):
            raise ValueError(
                "Invoice patient profile was not found."
            )

        return invoice

    @staticmethod
    def _create_payment(
        hospital_id,
        user_id,
        patient_profile_id,
        data,
    ):
        if not hospital_id:
            raise ValueError(
                "Hospital identification is required."
            )

        if not user_id:
            raise ValueError(
                "Authenticated user is required."
            )

        if not patient_profile_id:
            raise ValueError(
                "Patient profile is required."
            )

        invoice_id = PaymentService._required(
            data,
            "invoice_id",
        )

        invoice = PaymentService._invoice(
            hospital_id,
            invoice_id,
        )

        patient = invoice.get("patients") or {}

        if isinstance(patient, list):
            patient = patient[0] if patient else {}

        if str(patient.get("profile_id")) != str(patient_profile_id):
            raise ValueError(
                "Invoice does not belong to the selected patient."
            )

        if invoice.get("invoice_status") not in (
            PaymentService.OPEN_INVOICE_STATUSES
        ):
            raise ValueError(
                "Invoice is not open for payment."
            )

        outstanding = PaymentService._decimal(
            invoice.get("balance_due"),
            "Invoice has an invalid outstanding balance.",
        )

        if outstanding <= 0:
            raise ValueError(
                "Invoice has no outstanding balance."
            )

        amount = PaymentService._amount(
            data.get("amount", outstanding)
        )

        if amount > outstanding:
            raise ValueError(
                "Payment exceeds the outstanding invoice balance."
            )

        payment_method = PaymentService._required(
            data,
            "payment_method",
        ).lower()

        if payment_method not in PaymentService.ALLOWED_METHODS:
            raise ValueError("Invalid payment method.")

        environment = (
            PaymentService._environment()
            if payment_method == "mpesa"
            else "sandbox"
        )

        idempotency_key = data.get("idempotency_key")

        if idempotency_key is not None:
            idempotency_key = str(
                idempotency_key
            ).strip()

            if (
                not idempotency_key
                or len(idempotency_key) > 128
            ):
                raise ValueError(
                    "Invalid idempotency key."
                )

            existing_response = (
                PaymentService._client()
                .table("payments")
                .select("*")
                .eq("hospital_id", hospital_id)
                .eq("idempotency_key", idempotency_key)
                .limit(1)
                .execute()
            )

            existing = PaymentService._single(
                existing_response
            )

            if existing:
                existing_amount = PaymentService._decimal(
                    existing.get("amount"),
                    "Existing payment has an invalid amount.",
                )

                same_request = (
                    str(existing.get("invoice_id")) == str(invoice_id)
                    and str(existing.get("patient_profile_id"))
                    == str(patient_profile_id)
                    and existing_amount == amount
                    and existing.get("payment_method") == payment_method
                )

                if not same_request:
                    raise ValueError(
                        "Idempotency key was already used for another payment."
                    )

                return existing

        items_response = (
            PaymentService._client()
            .table("invoice_items")
            .select(
                "service_type, service_reference_id"
            )
            .eq("invoice_id", invoice_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        items = items_response.data or []

        service_types = {
            item.get("service_type")
            for item in items
            if item.get("service_type")
        }

        service_type = (
            next(iter(service_types))
            if len(service_types) == 1
            else "other"
        )

        service_references = {
            item.get("service_reference_id")
            for item in items
            if item.get("service_reference_id")
        }

        service_reference_id = (
            next(iter(service_references))
            if len(service_references) == 1
            else None
        )

        description = (
            data.get("description")
            or invoice.get("description")
        )

        if description is not None:
            description = str(description).strip()

            if len(description) > 1000:
                raise ValueError(
                    "Payment description is too long."
                )

        payload = {
            "hospital_id": hospital_id,
            "invoice_id": invoice_id,
            "patient_profile_id": patient_profile_id,
            "service_type": service_type,
            "service_reference_id": service_reference_id,
            "amount": float(amount),
            "currency": "KES",
            "payment_method": payment_method,
            "payment_environment": environment,
            "payment_status": "pending",
            "idempotency_key": idempotency_key,
            "description": description,
            "metadata": {},
            "created_by": user_id,
        }

        response = (
            PaymentService._client()
            .table("payments")
            .insert(payload)
            .execute()
        )

        payment = PaymentService._single(response)

        if not payment:
            raise RuntimeError(
                "Unable to create payment."
            )

        # Creating a payment record does not settle an invoice.
        return payment

    @staticmethod
    def create_payment(hospital_id, user_id, data):
        """
        Create a payment belonging to the authenticated patient.
        """

        return PaymentService._create_payment(
            hospital_id,
            user_id,
            user_id,
            data,
        )

    @staticmethod
    def create_staff_payment(hospital_id, user_id, data):
        """
        Create a payment on behalf of the patient attached to an invoice.
        """

        invoice_id = PaymentService._required(
            data,
            "invoice_id",
        )

        invoice = PaymentService._invoice(
            hospital_id,
            invoice_id,
        )

        patient = invoice.get("patients") or {}

        if isinstance(patient, list):
            patient = patient[0] if patient else {}

        return PaymentService._create_payment(
            hospital_id,
            user_id,
            patient.get("profile_id"),
            data,
        )

    @staticmethod
    def get_payment(hospital_id, payment_id):
        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        transactions = (
            PaymentService._client()
            .table("payment_transactions")
            .select("*")
            .eq("payment_id", payment_id)
            .order("created_at", desc=True)
            .execute()
        )

        refunds = (
            PaymentService._client()
            .table("payment_refunds")
            .select("*")
            .eq("payment_id", payment_id)
            .order("created_at", desc=True)
            .execute()
        )

        payment["transactions"] = (
            transactions.data or []
        )

        payment["refunds"] = (
            refunds.data or []
        )

        return payment

    @staticmethod
    def list_payments(
        hospital_id,
        patient_profile_id=None,
        payment_status=None,
        limit=100,
    ):
        try:
            limit = int(limit)

        except (TypeError, ValueError):
            raise ValueError("Invalid payment limit.")

        if limit < 1 or limit > 500:
            raise ValueError(
                "Payment limit must be between 1 and 500."
            )

        if payment_status:
            payment_status = str(
                payment_status
            ).strip().lower()

            if payment_status not in PaymentService.ALLOWED_STATUSES:
                raise ValueError(
                    "Invalid payment status."
                )

        query = (
            PaymentService._client()
            .table("payments")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if patient_profile_id:
            query = query.eq(
                "patient_profile_id",
                patient_profile_id,
            )

        if payment_status:
            query = query.eq(
                "payment_status",
                payment_status,
            )

        return query.execute().data or []

    # ========================================================
    # M-PESA CONFIGURATION AND HELPERS
    # ========================================================

    @staticmethod
    def _daraja_access_token():
        consumer_key = current_app.config.get(
            "MPESA_CONSUMER_KEY"
        )

        consumer_secret = current_app.config.get(
            "MPESA_CONSUMER_SECRET"
        )

        base_url = current_app.config.get(
            "MPESA_BASE_URL"
        )

        if not consumer_key or not consumer_secret or not base_url:
            raise ValueError(
                "M-Pesa credentials are not configured."
            )

        credentials = base64.b64encode(
            f"{consumer_key}:{consumer_secret}".encode()
        ).decode()

        response = requests.get(
            (
                f"{base_url.rstrip('/')}"
                "/oauth/v1/generate?grant_type=client_credentials"
            ),
            headers={
                "Authorization": f"Basic {credentials}",
            },
            timeout=30,
        )

        response.raise_for_status()

        token = response.json().get("access_token")

        if not token:
            raise ValueError(
                "Unable to obtain M-Pesa access token."
            )

        return token

    @staticmethod
    def _format_phone(phone):
        if not phone:
            raise ValueError(
                "M-Pesa phone number is required."
            )

        phone = re.sub(
            r"\D",
            "",
            str(phone),
        )

        if phone.startswith("0") and len(phone) == 10:
            phone = "254" + phone[1:]

        if len(phone) == 9 and phone[0] in {"7", "1"}:
            phone = "254" + phone

        if not re.fullmatch(r"254[17]\d{8}", phone):
            raise ValueError(
                "Enter a valid Kenyan M-Pesa phone number."
            )

        return phone

    @staticmethod
    def _timestamp():
        return datetime.now(timezone.utc).strftime(
            "%Y%m%d%H%M%S"
        )

    @staticmethod
    def _password(timestamp):
        shortcode = current_app.config.get(
            "MPESA_SHORTCODE"
        )

        passkey = current_app.config.get(
            "MPESA_PASSKEY"
        )

        if not shortcode or not passkey:
            raise ValueError(
                "M-Pesa shortcode or passkey is missing."
            )

        raw = f"{shortcode}{passkey}{timestamp}"

        return base64.b64encode(
            raw.encode()
        ).decode()

    # ========================================================
    # M-PESA STK PUSH
    # ========================================================

    @staticmethod
    def initiate_stk_push(
        hospital_id,
        user_id,
        payment_id,
        phone_number,
        initiated_by_staff=False,
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if not initiated_by_staff:
            if str(payment.get("patient_profile_id")) != str(user_id):
                raise ValueError(
                    "You cannot pay for another patient's payment."
                )

        if payment.get("payment_method") != "mpesa":
            raise ValueError(
                "This payment is not an M-Pesa payment."
            )

        if payment.get("payment_status") not in {
            "pending",
            "failed",
        }:
            raise ValueError(
                "This payment cannot accept another STK request."
            )

        if (
            payment.get("payment_environment")
            != PaymentService._environment()
        ):
            raise ValueError(
                "Payment environment mismatch."
            )

        amount_decimal = PaymentService._decimal(
            payment.get("amount"),
            "Payment has an invalid amount.",
        )

        if amount_decimal != amount_decimal.to_integral_value():
            raise ValueError(
                "M-Pesa STK Push requires a whole KES amount."
            )

        amount = int(amount_decimal)

        if amount < 1:
            raise ValueError(
                "M-Pesa amount must be at least KES 1."
            )

        phone = PaymentService._format_phone(
            phone_number
        )

        timestamp = PaymentService._timestamp()

        shortcode = current_app.config.get(
            "MPESA_SHORTCODE"
        )

        base_url = current_app.config.get(
            "MPESA_BASE_URL"
        )

        transaction_type = current_app.config.get(
            "MPESA_TRANSACTION_TYPE"
        )

        callback_url = current_app.config.get(
            "MPESA_CALLBACK_URL"
        )

        if not shortcode or not transaction_type or not base_url:
            raise ValueError(
                "M-Pesa configuration is incomplete."
            )

        if not callback_url:
            raise ValueError(
                "M-Pesa callback URL is not configured."
            )

        callback_token = current_app.config.get(
            "MPESA_CALLBACK_TOKEN"
        )

        if callback_token:
            separator = (
                "&" if "?" in callback_url else "?"
            )

            callback_url = (
                f"{callback_url}{separator}"
                f"token={callback_token}"
            )

        payload = {
            "BusinessShortCode": shortcode,
            "Password": PaymentService._password(timestamp),
            "Timestamp": timestamp,
            "TransactionType": transaction_type,
            "Amount": amount,
            "PartyA": phone,
            "PartyB": shortcode,
            "PhoneNumber": phone,
            "CallBackURL": callback_url,
            "AccountReference": str(payment_id)[:12],
            "TransactionDesc": (
                payment.get("description")
                or "Afya Smart invoice payment"
            )[:100],
        }

        access_token = PaymentService._daraja_access_token()

        response = requests.post(
            (
                f"{base_url.rstrip('/')}"
                "/mpesa/stkpush/v1/processrequest"
            ),
            json=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            timeout=30,
        )

        response.raise_for_status()

        result = response.json()

        if result.get("ResponseCode") not in {None, "0", 0}:
            raise ValueError(
                result.get("ResponseDescription")
                or result.get("errorMessage")
                or "M-Pesa rejected the STK request."
            )

        checkout_request_id = result.get(
            "CheckoutRequestID"
        )

        merchant_request_id = result.get(
            "MerchantRequestID"
        )

        if not checkout_request_id or not merchant_request_id:
            raise ValueError(
                result.get(
                    "errorMessage",
                    "M-Pesa did not return the required request IDs.",
                )
            )

        transaction = {
            "payment_id": payment_id,
            "provider": "daraja",
            "payment_environment": payment["payment_environment"],
            "transaction_status": "pending",
            "merchant_request_id": merchant_request_id,
            "checkout_request_id": checkout_request_id,
            "phone_number": phone,
            "amount": amount,
            "request_payload": {
                "phone_number": phone,
                "amount": amount,
                "timestamp": timestamp,
                "initiated_by": user_id,
                "initiated_by_staff": bool(initiated_by_staff),
            },
            "response_payload": result,
            "callback_payload": {},
        }

        saved_transaction = (
            PaymentService._client()
            .table("payment_transactions")
            .insert(transaction)
            .execute()
        )

        if not PaymentService._single(saved_transaction):
            raise RuntimeError(
                "Unable to save M-Pesa transaction."
            )

        updated_payment = (
            PaymentService._client()
            .table("payments")
            .update({
                "payment_status": "processing",
            })
            .eq("id", payment_id)
            .eq("hospital_id", hospital_id)
            .in_(
                "payment_status",
                ["pending", "failed"],
            )
            .execute()
        )

        if not PaymentService._single(updated_payment):
            raise ValueError(
                "Payment status could not be updated. Check the transaction before retrying."
            )

        return {
            "payment_id": payment_id,
            "checkout_request_id": checkout_request_id,
            "merchant_request_id": merchant_request_id,
            "response_description": result.get(
                "ResponseDescription"
            ),
            "customer_message": result.get(
                "CustomerMessage"
            ),
            "environment": payment["payment_environment"],
            "payment_status": "processing",
        }

    # ========================================================
    # INVOICE SETTLEMENT
    # ========================================================

    @staticmethod
    def _settle(
        hospital_id,
        payment_id,
        provider_reference=None,
    ):
        """
        Delegate settlement to the database's atomic RPC.

        Only call this after a validated successful M-Pesa callback
        or after staff have confirmed physical cash receipt.

        Never call this for payment initiation, failed payments,
        abandoned payments, or unverified external references.
        """

        response = PaymentService._client().rpc(
            "settle_invoice_payment",
            {
                "p_payment_id": payment_id,
                "p_hospital_id": hospital_id,
                "p_provider_reference": provider_reference,
            },
        ).execute()

        result = response.data

        if isinstance(result, dict):
            if result.get("success") is False:
                raise ValueError(
                    result.get(
                        "message",
                        "Payment settlement failed.",
                    )
                )

            if result.get("error"):
                raise ValueError(
                    str(result["error"])
                )

        return result

    # ========================================================
    # M-PESA CALLBACK PROCESSING
    # ========================================================

    @staticmethod
    def process_mpesa_callback(callback):
        if not isinstance(callback, dict):
            raise ValueError(
                "Invalid M-Pesa callback."
            )

        body = callback.get("Body") or {}
        stk = body.get("stkCallback") or {}

        checkout_request_id = stk.get(
            "CheckoutRequestID"
        )

        merchant_request_id = stk.get(
            "MerchantRequestID"
        )

        if not checkout_request_id or not merchant_request_id:
            raise ValueError(
                "Missing M-Pesa request identifiers."
            )

        client = PaymentService._client()

        transaction_response = (
            client
            .table("payment_transactions")
            .select("*")
            .eq("provider", "daraja")
            .eq(
                "checkout_request_id",
                checkout_request_id,
            )
            .eq(
                "merchant_request_id",
                merchant_request_id,
            )
            .limit(1)
            .execute()
        )

        transaction = PaymentService._single(
            transaction_response
        )

        if not transaction:
            raise ValueError(
                "Unknown M-Pesa transaction."
            )

        payment_response = (
            client
            .table("payments")
            .select("*")
            .eq("id", transaction["payment_id"])
            .eq(
                "hospital_id",
                transaction.get("hospital_id")
                or transaction.get("hospital_id"),
            )
            .limit(1)
            .execute()
        )

        payment = PaymentService._single(
            payment_response
        )

        # Some transaction schemas do not store hospital_id.
        # If the scoped query did not find the payment, retrieve by
        # payment ID and validate the linked hospital below.
        if not payment:
            payment_response = (
                client
                .table("payments")
                .select("*")
                .eq("id", transaction["payment_id"])
                .limit(1)
                .execute()
            )

            payment = PaymentService._single(
                payment_response
            )

        if not payment:
            raise ValueError(
                "Payment linked to transaction was not found."
            )

        if str(payment.get("hospital_id")) != str(
            transaction.get("hospital_id", payment.get("hospital_id"))
        ):
            raise ValueError(
                "Payment and transaction hospital do not match."
            )

        if payment.get("payment_method") != "mpesa":
            raise ValueError(
                "Transaction is not linked to an M-Pesa payment."
            )

        transaction_amount = PaymentService._decimal(
            transaction.get("amount"),
            "Transaction has an invalid amount.",
        )

        payment_amount = PaymentService._decimal(
            payment.get("amount"),
            "Payment has an invalid amount.",
        )

        if transaction_amount != payment_amount:
            raise ValueError(
                "Transaction amount does not match payment."
            )

        result_code = str(
            stk.get("ResultCode", "")
        )

        result_description = stk.get(
            "ResultDesc",
            "",
        )

        successful = result_code == "0"

        callback_metadata = stk.get(
            "CallbackMetadata"
        ) or {}

        metadata = {}

        for item in callback_metadata.get("Item", []):
            if isinstance(item, dict) and item.get("Name"):
                metadata[item["Name"]] = item.get("Value")

        now = PaymentService._now()

        # If this callback was already fully processed, do not repeat
        # settlement or change the transaction state.
        if (
            transaction.get("transaction_status") == "successful"
            and payment.get("payment_status") == "paid"
        ):
            return {
                "message": "Payment was already confirmed.",
                "payment_status": "paid",
            }

        if successful:
            callback_amount = metadata.get("Amount")
            receipt = metadata.get("MpesaReceiptNumber")
            callback_phone = metadata.get("PhoneNumber")

            if callback_amount is None or not receipt:
                raise ValueError(
                    "Successful callback is missing payment details."
                )

            callback_amount = PaymentService._decimal(
                callback_amount,
                "M-Pesa callback has an invalid amount.",
            )

            if callback_amount != transaction_amount:
                raise ValueError(
                    "M-Pesa callback amount does not match transaction."
                )

            if callback_amount != payment_amount:
                raise ValueError(
                    "Callback amount does not match payment."
                )

            if callback_phone is not None:
                stored_phone = transaction.get(
                    "phone_number"
                )

                if stored_phone:
                    normalized_callback_phone = re.sub(
                        r"\D",
                        "",
                        str(callback_phone),
                    )

                    normalized_stored_phone = re.sub(
                        r"\D",
                        "",
                        str(stored_phone),
                    )

                    if (
                        normalized_callback_phone
                        != normalized_stored_phone
                    ):
                        raise ValueError(
                            "M-Pesa callback phone number does not match."
                        )

            receipt = str(receipt).strip().upper()

            if not receipt:
                raise ValueError(
                    "M-Pesa receipt number is invalid."
                )

            existing_receipt = (
                client
                .table("payment_transactions")
                .select("id, payment_id")
                .eq("provider", "daraja")
                .eq(
                    "payment_environment",
                    transaction.get("payment_environment"),
                )
                .eq(
                    "mpesa_receipt_number",
                    receipt,
                )
                .limit(1)
                .execute()
            )

            existing_receipt_row = PaymentService._single(
                existing_receipt
            )

            if (
                existing_receipt_row
                and str(existing_receipt_row.get("id"))
                != str(transaction["id"])
            ):
                raise ValueError(
                    "M-Pesa receipt has already been used."
                )

            # A failed/expired/cancelled payment must not be silently
            # resurrected by an unrelated callback.
            if payment.get("payment_status") in {
                "cancelled",
                "expired",
                "reversed",
                "refunded",
            }:
                raise ValueError(
                    "This payment is no longer eligible for settlement."
                )

            # Only this verified callback path calls _settle().
            settlement = PaymentService._settle(
                payment["hospital_id"],
                payment["id"],
                receipt,
            )

            updated_transaction = (
                client
                .table("payment_transactions")
                .update({
                    "transaction_status": "successful",
                    "mpesa_receipt_number": receipt,
                    "result_code": result_code,
                    "result_description": result_description,
                    "callback_payload": callback,
                    "callback_received_at": now,
                    "processed_at": now,
                })
                .eq("id", transaction["id"])
                .execute()
            )

            if not PaymentService._single(
                updated_transaction
            ):
                current_app.logger.error(
                    "Payment %s was settled but transaction %s could not be marked successful.",
                    payment["id"],
                    transaction["id"],
                )

            return {
                "message": "M-Pesa payment confirmed.",
                "payment_status": "paid",
                "settlement": settlement,
            }

        # Do not overwrite a payment already settled successfully.
        if payment.get("payment_status") == "paid":
            return {
                "message": "Payment was already confirmed.",
                "payment_status": "paid",
            }

        # A failed callback updates only payment/transaction status.
        # It never calls _settle and never changes invoice balances.
        (
            client
            .table("payment_transactions")
            .update({
                "transaction_status": "failed",
                "result_code": result_code,
                "result_description": result_description,
                "callback_payload": callback,
                "callback_received_at": now,
                "processed_at": now,
            })
            .eq("id", transaction["id"])
            .execute()
        )

        if payment.get("payment_status") == "processing":
            (
                client
                .table("payments")
                .update({
                    "payment_status": "failed",
                })
                .eq("id", payment["id"])
                .eq("hospital_id", payment["hospital_id"])
                .eq("payment_status", "processing")
                .execute()
            )

        return {
            "message": "M-Pesa payment failed.",
            "payment_status": "failed",
            "result_description": result_description,
        }

    # ========================================================
    # CASH PAYMENT CONFIRMATION
    # ========================================================

    @staticmethod
    def confirm_cash_payment(
        hospital_id,
        user_id,
        payment_id,
        reference=None,
    ):
        """
        Confirm physical cash received by authorized hospital staff.

        Choosing cash at checkout does not settle the invoice.
        Settlement happens only when staff record actual receipt.
        """

        if not user_id:
            raise ValueError(
                "Authenticated staff user is required."
            )

        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if payment.get("payment_method") != "cash":
            raise ValueError(
                "Payment is not a cash payment."
            )

        if payment.get("payment_status") != "pending":
            if payment.get("payment_status") == "paid":
                raise ValueError(
                    "Cash payment has already been confirmed."
                )

            raise ValueError(
                "Cash payment is not pending."
            )

        if reference is not None:
            reference = str(reference).strip()

            if len(reference) > 128:
                raise ValueError(
                    "Cash payment reference is too long."
                )

        # The database RPC must verify that this is a cash payment,
        # that it is still pending, and that it has not been settled.
        settlement = PaymentService._settle(
            hospital_id,
            payment_id,
            reference,
        )

        # Do not update the payment to paid here. The settlement RPC
        # owns the payment and invoice financial state transition.
        # This update only records the staff confirmation metadata.
        updated = (
            PaymentService._client()
            .table("payments")
            .update({
                "metadata": {
                    **(payment.get("metadata") or {}),
                    "cash_confirmation_reference": reference,
                    "cash_confirmed_at": PaymentService._now(),
                    "cash_confirmed_by": user_id,
                },
                "confirmed_by": user_id,
            })
            .eq("id", payment_id)
            .eq("hospital_id", hospital_id)
            .eq("payment_status", "paid")
            .execute()
        )

        if not PaymentService._single(updated):
            current_app.logger.warning(
                "Cash payment %s was settled but confirmation metadata was not saved.",
                payment_id,
            )

        return {
            "message": "Cash receipt recorded.",
            "payment_status": "paid",
            "settlement": settlement,
        }

    # ========================================================
    # EXTERNAL PAYMENT REFERENCES
    # ========================================================

    @staticmethod
    def record_external_payment(
        hospital_id,
        user_id,
        payment_id,
        provider_reference,
    ):
        """
        Record a bank-transfer or card reference without settling
        the invoice.

        A reference is not proof that funds were received. The payment
        remains processing until an independent verification process
        confirms the transaction.
        """

        if not user_id:
            raise ValueError(
                "Authenticated staff user is required."
            )

        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        provider = payment.get("payment_method")

        if provider not in {
            "bank_transfer",
            "card",
        }:
            raise ValueError(
                "Payment is not an external payment."
            )

        if payment.get("payment_status") not in {
            "pending",
            "processing",
        }:
            raise ValueError(
                "Payment cannot accept an external reference."
            )

        if (
            not provider_reference
            or not str(provider_reference).strip()
        ):
            raise ValueError(
                "Provider reference is required."
            )

        provider_reference = str(
            provider_reference
        ).strip()

        if len(provider_reference) > 128:
            raise ValueError(
                "Provider reference is too long."
            )

        client = PaymentService._client()

        existing_response = (
            client
            .table("payment_transactions")
            .select("*")
            .eq("payment_id", payment_id)
            .eq("provider", provider)
            .execute()
        )

        existing_transactions = (
            existing_response.data or []
        )

        transaction = None

        for existing in existing_transactions:
            saved_reference = (
                existing.get("response_payload") or {}
            ).get("provider_reference")

            if saved_reference == provider_reference:
                transaction = existing
                break

            if saved_reference:
                raise ValueError(
                    "A different provider reference is already recorded."
                )

        if transaction is None:
            transaction_payload = {
                "payment_id": payment_id,
                "provider": provider,
                "payment_environment": payment.get(
                    "payment_environment"
                ),
                "transaction_status": "pending",
                "amount": payment["amount"],
                "request_payload": {
                    "recorded_by": user_id,
                },
                "response_payload": {
                    "provider_reference": provider_reference,
                    "recorded_by": user_id,
                    "recorded_at": PaymentService._now(),
                    "verification_status": "awaiting_verification",
                },
                "callback_payload": {},
            }

            response = (
                client
                .table("payment_transactions")
                .insert(transaction_payload)
                .execute()
            )

            transaction = PaymentService._single(
                response
            )

            if not transaction:
                raise ValueError(
                    "Unable to record external payment."
                )

        # A reference alone is not proof of settlement.
        # Never call _settle() from this method.
        if payment.get("payment_status") == "pending":
            updated = (
                client
                .table("payments")
                .update({
                    "payment_status": "processing",
                })
                .eq("id", payment_id)
                .eq("hospital_id", hospital_id)
                .eq("payment_status", "pending")
                .execute()
            )

            if not PaymentService._single(updated):
                raise ValueError(
                    "Payment status could not be updated. Verify its current status before retrying."
                )

        return {
            "payment_id": payment_id,
            "transaction_id": transaction.get("id"),
            "provider": provider,
            "provider_reference": provider_reference,
            "payment_status": "processing",
            "verification_status": "awaiting_verification",
            "message": (
                "Reference recorded. The invoice remains outstanding "
                "until payment is verified."
            ),
        }

    # ========================================================
    # REFUNDS
    # ========================================================

    @staticmethod
    def request_refund(
        hospital_id,
        user_id,
        payment_id,
        amount,
        reason,
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if payment.get("payment_status") not in {
            "paid",
            "partially_refunded",
        }:
            raise ValueError(
                "Payment cannot be refunded."
            )

        amount = PaymentService._amount(amount)

        if not reason or not str(reason).strip():
            raise ValueError(
                "Refund reason is required."
            )

        existing_response = (
            PaymentService._client()
            .table("payment_refunds")
            .select("amount, refund_status")
            .eq("payment_id", payment_id)
            .execute()
        )

        existing = existing_response.data or []

        committed = sum(
            (
                PaymentService._decimal(
                    refund.get("amount"),
                    "Existing refund has an invalid amount.",
                )
                for refund in existing
                if refund.get("refund_status")
                in PaymentService.REFUND_COMMITTED_STATUSES
            ),
            Decimal("0.00"),
        )

        paid_amount = PaymentService._decimal(
            payment.get("amount"),
            "Payment has an invalid amount.",
        )

        remaining = paid_amount - committed

        if amount > remaining:
            raise ValueError(
                "Refund exceeds the remaining refundable amount."
            )

        payload = {
            "payment_id": payment_id,
            "amount": float(amount),
            "currency": "KES",
            "refund_status": "requested",
            "reason": str(reason).strip(),
            "requested_by": user_id,
            "metadata": {},
        }

        response = (
            PaymentService._client()
            .table("payment_refunds")
            .insert(payload)
            .execute()
        )

        refund = PaymentService._single(response)

        if not refund:
            raise ValueError(
                "Unable to create refund request."
            )

        return refund

    @staticmethod
    def process_refund(
        hospital_id,
        user_id,
        refund_id,
        decision,
        provider_reference=None,
    ):
        if decision not in {
            "processing",
            "completed",
            "rejected",
            "failed",
        }:
            raise ValueError(
                "Invalid refund decision."
            )

        if decision == "completed":
            if (
                not provider_reference
                or not str(provider_reference).strip()
            ):
                raise ValueError(
                    "A verified refund provider reference is required."
                )

            provider_reference = str(
                provider_reference
            ).strip()

            if len(provider_reference) > 128:
                raise ValueError(
                    "Refund provider reference is too long."
                )

        response = PaymentService._client().rpc(
            "process_payment_refund_atomic",
            {
                "p_hospital_id": hospital_id,
                "p_refund_id": refund_id,
                "p_user_id": user_id,
                "p_decision": decision,
                "p_provider_reference": provider_reference,
            },
        ).execute()

        result = response.data

        if isinstance(result, dict):
            if result.get("success") is False:
                raise ValueError(
                    result.get(
                        "message",
                        "Refund processing failed.",
                    )
                )

            if result.get("error"):
                raise ValueError(
                    str(result["error"])
                )

        return result
import base64
import re
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

import requests
from flask import current_app

from ..extensions import get_supabase_admin


class PaymentService:

    ALLOWED_METHODS = {
        "mpesa",
        "cash",
        "bank_transfer",
        "card",
    }

    ALLOWED_STATUSES = {
        "pending",
        "processing",
        "paid",
        "failed",
        "cancelled",
        "partially_refunded",
        "refunded",
        "reversed",
        "expired",
    }

    OPEN_INVOICE_STATUSES = {
        "issued",
        "partially_paid",
    }

    REFUND_COMMITTED_STATUSES = {
        "requested",
        "processing",
        "completed",
    }

    @staticmethod
    def _client():
        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Payment database is unavailable."
            )

        return client

    @staticmethod
    def _single(response):
        if not response or not response.data:
            return None

        if isinstance(response.data, list):
            return response.data[0] if response.data else None

        return response.data

    @staticmethod
    def _amount(value):
        try:
            amount = Decimal(str(value)).quantize(
                Decimal("0.01")
            )
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Invalid payment amount.")

        if not amount.is_finite() or amount <= 0:
            raise ValueError("Payment amount must be positive.")

        if amount > Decimal("10000000"):
            raise ValueError(
                "Payment amount exceeds the allowed limit."
            )

        return amount

    @staticmethod
    def _required(data, field):
        if not isinstance(data, dict):
            raise ValueError("Invalid request data.")

        value = data.get(field)

        if value is None or str(value).strip() == "":
            raise ValueError(f"{field} is required.")

        return str(value).strip()

    @staticmethod
    def _environment():
        environment = current_app.config.get(
            "MPESA_ENVIRONMENT"
        )

        if environment not in {"sandbox", "production"}:
            raise ValueError("Invalid M-Pesa environment.")

        return environment

    @staticmethod
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _payment(hospital_id, payment_id):
        response = (
            PaymentService._client()
            .table("payments")
            .select("*")
            .eq("id", payment_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        payment = PaymentService._single(response)

        if not payment:
            raise ValueError("Payment not found.")

        return payment

    @staticmethod
    def _invoice(hospital_id, invoice_id):
        response = (
            PaymentService._client()
            .table("invoices")
            .select("*, patients(id, profile_id, hospital_id)")
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice = PaymentService._single(response)

        if not invoice:
            raise ValueError("Invoice not found.")

        patient = invoice.get("patients") or {}

        if str(patient.get("hospital_id")) != str(hospital_id):
            raise ValueError(
                "Invoice patient does not belong to this hospital."
            )

        if not patient.get("profile_id"):
            raise ValueError(
                "Invoice patient profile was not found."
            )

        return invoice

    @staticmethod
    def _create_payment(
        hospital_id,
        user_id,
        patient_profile_id,
        data,
    ):
        if not user_id:
            raise ValueError(
                "Authenticated user is required."
            )

        if not patient_profile_id:
            raise ValueError(
                "Patient profile is required."
            )

        invoice_id = PaymentService._required(
            data,
            "invoice_id",
        )

        invoice = PaymentService._invoice(
            hospital_id,
            invoice_id,
        )

        patient = invoice.get("patients") or {}

        if str(patient.get("profile_id")) != str(patient_profile_id):
            raise ValueError(
                "Invoice does not belong to the selected patient."
            )

        if invoice.get("invoice_status") not in (
            PaymentService.OPEN_INVOICE_STATUSES
        ):
            raise ValueError(
                "Invoice is not open for payment."
            )

        try:
            outstanding = Decimal(
                str(invoice.get("balance_due"))
            ).quantize(Decimal("0.01"))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError(
                "Invoice has an invalid outstanding balance."
            )

        if outstanding <= 0:
            raise ValueError(
                "Invoice has no outstanding balance."
            )

        amount = PaymentService._amount(
            data.get("amount", outstanding)
        )

        if amount > outstanding:
            raise ValueError(
                "Payment exceeds the outstanding invoice balance."
            )

        payment_method = PaymentService._required(
            data,
            "payment_method",
        ).lower()

        if payment_method not in PaymentService.ALLOWED_METHODS:
            raise ValueError("Invalid payment method.")

        environment = (
            PaymentService._environment()
            if payment_method == "mpesa"
            else "sandbox"
        )

        idempotency_key = data.get("idempotency_key")

        if idempotency_key is not None:
            idempotency_key = str(idempotency_key).strip()

            if not idempotency_key or len(idempotency_key) > 128:
                raise ValueError("Invalid idempotency key.")

            existing_response = (
                PaymentService._client()
                .table("payments")
                .select("*")
                .eq("hospital_id", hospital_id)
                .eq("idempotency_key", idempotency_key)
                .limit(1)
                .execute()
            )

            existing = PaymentService._single(
                existing_response
            )

            if existing:
                try:
                    existing_amount = Decimal(
                        str(existing.get("amount"))
                    ).quantize(Decimal("0.01"))
                except (InvalidOperation, TypeError, ValueError):
                    raise ValueError(
                        "Existing payment has an invalid amount."
                    )

                same_request = (
                    str(existing.get("invoice_id")) == str(invoice_id)
                    and str(existing.get("patient_profile_id"))
                    == str(patient_profile_id)
                    and existing_amount == amount
                    and existing.get("payment_method") == payment_method
                )

                if not same_request:
                    raise ValueError(
                        "Idempotency key was already used for another payment."
                    )

                return existing

        items_response = (
            PaymentService._client()
            .table("invoice_items")
            .select("service_type, service_reference_id")
            .eq("invoice_id", invoice_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        items = items_response.data or []

        service_types = {
            item.get("service_type")
            for item in items
            if item.get("service_type")
        }

        service_type = (
            next(iter(service_types))
            if len(service_types) == 1
            else "other"
        )

        service_references = {
            item.get("service_reference_id")
            for item in items
            if item.get("service_reference_id")
        }

        service_reference_id = (
            next(iter(service_references))
            if len(service_references) == 1
            else None
        )

        payload = {
            "hospital_id": hospital_id,
            "invoice_id": invoice_id,
            "patient_profile_id": patient_profile_id,
            "service_type": service_type,
            "service_reference_id": service_reference_id,
            "amount": float(amount),
            "currency": "KES",
            "payment_method": payment_method,
            "payment_environment": environment,
            "payment_status": "pending",
            "idempotency_key": idempotency_key,
            "description": (
                data.get("description")
                or invoice.get("description")
            ),
            "metadata": {},
            "created_by": user_id,
        }

        response = (
            PaymentService._client()
            .table("payments")
            .insert(payload)
            .execute()
        )

        payment = PaymentService._single(response)

        if not payment:
            raise ValueError("Unable to create payment.")

        return payment

    @staticmethod
    def create_payment(hospital_id, user_id, data):
        """
        Create a payment belonging to the authenticated patient.
        """

        return PaymentService._create_payment(
            hospital_id,
            user_id,
            user_id,
            data,
        )

    @staticmethod
    def create_staff_payment(hospital_id, user_id, data):
        """
        Create a payment on behalf of the patient attached to an invoice.
        """

        invoice_id = PaymentService._required(
            data,
            "invoice_id",
        )

        invoice = PaymentService._invoice(
            hospital_id,
            invoice_id,
        )

        patient = invoice.get("patients") or {}

        return PaymentService._create_payment(
            hospital_id,
            user_id,
            patient.get("profile_id"),
            data,
        )

    @staticmethod
    def get_payment(hospital_id, payment_id):
        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        transactions = (
            PaymentService._client()
            .table("payment_transactions")
            .select("*")
            .eq("payment_id", payment_id)
            .order("created_at", desc=True)
            .execute()
        )

        refunds = (
            PaymentService._client()
            .table("payment_refunds")
            .select("*")
            .eq("payment_id", payment_id)
            .order("created_at", desc=True)
            .execute()
        )

        payment["transactions"] = transactions.data or []
        payment["refunds"] = refunds.data or []

        return payment

    @staticmethod
    def list_payments(
        hospital_id,
        patient_profile_id=None,
        payment_status=None,
        limit=100,
    ):
        try:
            limit = max(1, min(int(limit), 500))
        except (TypeError, ValueError):
            raise ValueError("Invalid payment limit.")

        query = (
            PaymentService._client()
            .table("payments")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if patient_profile_id:
            query = query.eq(
                "patient_profile_id",
                patient_profile_id,
            )

        if payment_status:
            if payment_status not in PaymentService.ALLOWED_STATUSES:
                raise ValueError("Invalid payment status.")

            query = query.eq(
                "payment_status",
                payment_status,
            )

        return query.execute().data or []

    # ========================================================
    # M-PESA CONFIGURATION AND HELPERS
    # ========================================================

    @staticmethod
    def _daraja_access_token():
        consumer_key = current_app.config.get(
            "MPESA_CONSUMER_KEY"
        )

        consumer_secret = current_app.config.get(
            "MPESA_CONSUMER_SECRET"
        )

        base_url = current_app.config.get(
            "MPESA_BASE_URL"
        )

        if not consumer_key or not consumer_secret or not base_url:
            raise ValueError(
                "M-Pesa credentials are not configured."
            )

        credentials = base64.b64encode(
            f"{consumer_key}:{consumer_secret}".encode()
        ).decode()

        response = requests.get(
            (
                f"{base_url.rstrip('/')}"
                "/oauth/v1/generate?grant_type=client_credentials"
            ),
            headers={
                "Authorization": f"Basic {credentials}",
            },
            timeout=30,
        )

        response.raise_for_status()

        token = response.json().get("access_token")

        if not token:
            raise ValueError(
                "Unable to obtain M-Pesa access token."
            )

        return token

    @staticmethod
    def _format_phone(phone):
        if not phone:
            raise ValueError(
                "M-Pesa phone number is required."
            )

        phone = re.sub(r"\D", "", str(phone))

        if phone.startswith("0") and len(phone) == 10:
            phone = "254" + phone[1:]

        if len(phone) == 9 and phone[0] in {"7", "1"}:
            phone = "254" + phone

        if not re.fullmatch(r"254[17]\d{8}", phone):
            raise ValueError(
                "Enter a valid Kenyan M-Pesa phone number."
            )

        return phone

    @staticmethod
    def _timestamp():
        return datetime.now(timezone.utc).strftime(
            "%Y%m%d%H%M%S"
        )

    @staticmethod
    def _password(timestamp):
        shortcode = current_app.config.get(
            "MPESA_SHORTCODE"
        )

        passkey = current_app.config.get(
            "MPESA_PASSKEY"
        )

        if not shortcode or not passkey:
            raise ValueError(
                "M-Pesa shortcode or passkey is missing."
            )

        raw = f"{shortcode}{passkey}{timestamp}"

        return base64.b64encode(
            raw.encode()
        ).decode()

    # ========================================================
    # M-PESA STK PUSH
    # ========================================================

    @staticmethod
    def initiate_stk_push(
        hospital_id,
        user_id,
        payment_id,
        phone_number,
        initiated_by_staff=False,
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if not initiated_by_staff:
            if str(payment.get("patient_profile_id")) != str(user_id):
                raise ValueError(
                    "You cannot pay for another patient's payment."
                )

        if payment.get("payment_method") != "mpesa":
            raise ValueError(
                "This payment is not an M-Pesa payment."
            )

        if payment.get("payment_status") not in {
            "pending",
            "failed",
        }:
            raise ValueError(
                "This payment cannot accept another STK request."
            )

        if (
            payment.get("payment_environment")
            != PaymentService._environment()
        ):
            raise ValueError(
                "Payment environment mismatch."
            )

        amount_decimal = Decimal(
            str(payment["amount"])
        )

        if amount_decimal != amount_decimal.to_integral_value():
            raise ValueError(
                "M-Pesa STK Push requires a whole KES amount."
            )

        amount = int(amount_decimal)

        if amount < 1:
            raise ValueError(
                "M-Pesa amount must be at least KES 1."
            )

        phone = PaymentService._format_phone(
            phone_number
        )

        timestamp = PaymentService._timestamp()

        shortcode = current_app.config.get(
            "MPESA_SHORTCODE"
        )

        base_url = current_app.config.get(
            "MPESA_BASE_URL"
        )

        transaction_type = current_app.config.get(
            "MPESA_TRANSACTION_TYPE"
        )

        callback_url = current_app.config.get(
            "MPESA_CALLBACK_URL"
        )

        if not shortcode or not transaction_type or not base_url:
            raise ValueError(
                "M-Pesa configuration is incomplete."
            )

        if not callback_url:
            raise ValueError(
                "M-Pesa callback URL is not configured."
            )

        callback_token = current_app.config.get(
            "MPESA_CALLBACK_TOKEN"
        )

        if callback_token:
            separator = (
                "&"
                if "?" in callback_url
                else "?"
            )

            callback_url = (
                f"{callback_url}{separator}"
                f"token={callback_token}"
            )

        payload = {
            "BusinessShortCode": shortcode,
            "Password": PaymentService._password(timestamp),
            "Timestamp": timestamp,
            "TransactionType": transaction_type,
            "Amount": amount,
            "PartyA": phone,
            "PartyB": shortcode,
            "PhoneNumber": phone,
            "CallBackURL": callback_url,
            "AccountReference": str(payment_id)[:12],
            "TransactionDesc": (
                payment.get("description")
                or "Afya Smart invoice payment"
            )[:100],
        }

        access_token = PaymentService._daraja_access_token()

        response = requests.post(
            (
                f"{base_url.rstrip('/')}"
                "/mpesa/stkpush/v1/processrequest"
            ),
            json=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            timeout=30,
        )

        response.raise_for_status()

        result = response.json()

        if result.get("ResponseCode") not in {None, "0", 0}:
            raise ValueError(
                result.get("ResponseDescription")
                or result.get("errorMessage")
                or "M-Pesa rejected the STK request."
            )

        checkout_request_id = result.get(
            "CheckoutRequestID"
        )

        merchant_request_id = result.get(
            "MerchantRequestID"
        )

        if not checkout_request_id or not merchant_request_id:
            raise ValueError(
                result.get(
                    "errorMessage",
                    "M-Pesa did not return the required request IDs.",
                )
            )

        transaction = {
            "payment_id": payment_id,
            "provider": "daraja",
            "payment_environment": payment["payment_environment"],
            "transaction_status": "pending",
            "merchant_request_id": merchant_request_id,
            "checkout_request_id": checkout_request_id,
            "phone_number": phone,
            "amount": amount,
            "request_payload": {
                "phone_number": phone,
                "amount": amount,
                "timestamp": timestamp,
                "initiated_by": user_id,
                "initiated_by_staff": bool(initiated_by_staff),
            },
            "response_payload": result,
            "callback_payload": {},
        }

        saved_transaction = (
            PaymentService._client()
            .table("payment_transactions")
            .insert(transaction)
            .execute()
        )

        if not PaymentService._single(saved_transaction):
            raise ValueError(
                "Unable to save M-Pesa transaction."
            )

        updated_payment = (
            PaymentService._client()
            .table("payments")
            .update({
                "payment_status": "processing",
            })
            .eq("id", payment_id)
            .eq("hospital_id", hospital_id)
            .in_(
                "payment_status",
                ["pending", "failed"],
            )
            .execute()
        )

        if not PaymentService._single(updated_payment):
            raise ValueError(
                "Payment status could not be updated."
            )

        return {
            "payment_id": payment_id,
            "checkout_request_id": checkout_request_id,
            "merchant_request_id": merchant_request_id,
            "response_description": result.get(
                "ResponseDescription"
            ),
            "customer_message": result.get(
                "CustomerMessage"
            ),
            "environment": payment["payment_environment"],
            "payment_status": "processing",
        }

    # ========================================================
    # INVOICE SETTLEMENT
    # ========================================================

    @staticmethod
    def _settle(
        hospital_id,
        payment_id,
        provider_reference=None,
    ):
        """
        Delegate invoice settlement to the database's atomic RPC.

        This must only be called after verified payment or confirmed
        physical cash receipt. Failed or unverified payments must
        never call this method.
        """

        response = PaymentService._client().rpc(
            "settle_invoice_payment",
            {
                "p_payment_id": payment_id,
                "p_hospital_id": hospital_id,
                "p_provider_reference": provider_reference,
            },
        ).execute()

        result = response.data

        if isinstance(result, dict) and result.get("success") is False:
            raise ValueError(
                result.get(
                    "message",
                    "Payment settlement failed.",
                )
            )

        return result

    # ========================================================
    # M-PESA CALLBACK PROCESSING
    # ========================================================

    @staticmethod
    def process_mpesa_callback(callback):
        if not isinstance(callback, dict):
            raise ValueError(
                "Invalid M-Pesa callback."
            )

        body = callback.get("Body") or {}
        stk = body.get("stkCallback") or {}

        checkout_request_id = stk.get(
            "CheckoutRequestID"
        )

        merchant_request_id = stk.get(
            "MerchantRequestID"
        )

        if not checkout_request_id or not merchant_request_id:
            raise ValueError(
                "Missing M-Pesa request identifiers."
            )

        transaction_response = (
            PaymentService._client()
            .table("payment_transactions")
            .select("*")
            .eq("provider", "daraja")
            .eq(
                "checkout_request_id",
                checkout_request_id,
            )
            .eq(
                "merchant_request_id",
                merchant_request_id,
            )
            .limit(1)
            .execute()
        )

        transaction = PaymentService._single(
            transaction_response
        )

        if not transaction:
            raise ValueError(
                "Unknown M-Pesa transaction."
            )

        payment_response = (
            PaymentService._client()
            .table("payments")
            .select("*")
            .eq("id", transaction["payment_id"])
            .eq(
                "payment_environment",
                transaction["payment_environment"],
            )
            .limit(1)
            .execute()
        )

        payment = PaymentService._single(
            payment_response
        )

        if not payment:
            raise ValueError(
                "Payment linked to transaction was not found."
            )

        if payment.get("payment_method") != "mpesa":
            raise ValueError(
                "Transaction is not linked to an M-Pesa payment."
            )

        if (
            Decimal(str(payment["amount"]))
            != Decimal(str(transaction["amount"]))
        ):
            raise ValueError(
                "Transaction amount does not match payment."
            )

        result_code = str(
            stk.get("ResultCode", "")
        )

        result_description = stk.get(
            "ResultDesc",
            "",
        )

        successful = result_code == "0"

        callback_metadata = stk.get(
            "CallbackMetadata"
        ) or {}

        metadata = {}

        for item in callback_metadata.get("Item", []):
            if item.get("Name"):
                metadata[item["Name"]] = item.get("Value")

        now = PaymentService._now()

        # A previously settled payment must not be settled again.
        if (
            successful
            and payment.get("payment_status") == "paid"
            and transaction.get("transaction_status") == "successful"
        ):
            return {
                "message": "Payment was already confirmed.",
                "payment_status": "paid",
            }

        if successful:
            callback_amount = metadata.get("Amount")
            receipt = metadata.get("MpesaReceiptNumber")
            callback_phone = metadata.get("PhoneNumber")

            if callback_amount is None or not receipt:
                raise ValueError(
                    "Successful callback is missing payment details."
                )

            if (
                Decimal(str(callback_amount))
                != Decimal(str(transaction["amount"]))
            ):
                raise ValueError(
                    "M-Pesa callback amount does not match transaction."
                )

            if (
                Decimal(str(callback_amount))
                != Decimal(str(payment["amount"]))
            ):
                raise ValueError(
                    "Callback amount does not match payment."
                )

            if callback_phone is not None:
                stored_phone = transaction.get(
                    "phone_number"
                )

                if stored_phone:
                    normalized_callback_phone = re.sub(
                        r"\D",
                        "",
                        str(callback_phone),
                    )

                    normalized_stored_phone = re.sub(
                        r"\D",
                        "",
                        str(stored_phone),
                    )

                    if (
                        normalized_callback_phone
                        != normalized_stored_phone
                    ):
                        raise ValueError(
                            "M-Pesa callback phone number does not match."
                        )

            existing_receipt = (
                PaymentService._client()
                .table("payment_transactions")
                .select("id")
                .eq("provider", "daraja")
                .eq(
                    "payment_environment",
                    transaction["payment_environment"],
                )
                .eq(
                    "mpesa_receipt_number",
                    str(receipt),
                )
                .limit(1)
                .execute()
            )

            existing_receipt_row = PaymentService._single(
                existing_receipt
            )

            if (
                existing_receipt_row
                and str(existing_receipt_row.get("id"))
                != str(transaction["id"])
            ):
                raise ValueError(
                    "M-Pesa receipt has already been used."
                )

            # Only a successful, validated Daraja callback can settle
            # an M-Pesa payment.
            settlement = PaymentService._settle(
                payment["hospital_id"],
                payment["id"],
                str(receipt),
            )

            (
                PaymentService._client()
                .table("payment_transactions")
                .update({
                    "transaction_status": "successful",
                    "mpesa_receipt_number": str(receipt),
                    "result_code": result_code,
                    "result_description": result_description,
                    "callback_payload": callback,
                    "callback_received_at": now,
                    "processed_at": now,
                })
                .eq("id", transaction["id"])
                .execute()
            )

            return {
                "message": "M-Pesa payment confirmed.",
                "payment_status": "paid",
                "settlement": settlement,
            }

        # Failed callbacks update payment status only.
        # They do not call invoice settlement and cannot reduce
        # the outstanding invoice balance.
        if payment.get("payment_status") == "paid":
            return {
                "message": "Payment was already confirmed.",
                "payment_status": "paid",
            }

        (
            PaymentService._client()
            .table("payment_transactions")
            .update({
                "transaction_status": "failed",
                "result_code": result_code,
                "result_description": result_description,
                "callback_payload": callback,
                "callback_received_at": now,
                "processed_at": now,
            })
            .eq("id", transaction["id"])
            .execute()
        )

        if payment.get("payment_status") == "processing":
            (
                PaymentService._client()
                .table("payments")
                .update({
                    "payment_status": "failed",
                })
                .eq("id", payment["id"])
                .eq("hospital_id", payment["hospital_id"])
                .eq("payment_status", "processing")
                .execute()
            )

        return {
            "message": "M-Pesa payment failed.",
            "payment_status": "failed",
            "result_description": result_description,
        }

    # ========================================================
    # CASH PAYMENT CONFIRMATION
    # ========================================================

    @staticmethod
    def confirm_cash_payment(
        hospital_id,
        user_id,
        payment_id,
        reference=None,
    ):
        """
        Confirm physical cash received by authorized hospital staff.

        Selecting cash as a payment method does not settle the invoice.
        This method is called only when staff record the actual receipt.
        """

        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if payment.get("payment_method") != "cash":
            raise ValueError(
                "Payment is not a cash payment."
            )

        if payment.get("payment_status") != "pending":
            raise ValueError(
                "Cash payment is not pending."
            )

        if reference is not None:
            reference = str(reference).strip()

            if len(reference) > 128:
                raise ValueError(
                    "Cash payment reference is too long."
                )

        # Cash is settled only after staff explicitly confirm receipt.
        settlement = PaymentService._settle(
            hospital_id,
            payment_id,
            reference,
        )

        metadata = {
            **(payment.get("metadata") or {}),
            "cash_confirmation_reference": reference,
            "cash_confirmed_at": PaymentService._now(),
            "cash_confirmed_by": user_id,
        }

        (
            PaymentService._client()
            .table("payments")
            .update({
                "metadata": metadata,
                "confirmed_by": user_id,
            })
            .eq("id", payment_id)
            .eq("hospital_id", hospital_id)
            .eq("payment_status", "paid")
            .execute()
        )

        return {
            "message": "Cash receipt recorded.",
            "settlement": settlement,
        }

    # ========================================================
    # EXTERNAL PAYMENT REFERENCES
    # ========================================================

    @staticmethod
    def record_external_payment(
        hospital_id,
        user_id,
        payment_id,
        provider_reference,
    ):
        """
        Record a card or bank-transfer reference without settling
        the invoice.

        A reference is not proof of successful payment. The payment
        remains pending/processing until a trusted provider callback
        or a separate verified reconciliation process confirms it.
        """

        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if payment.get("payment_method") not in {
            "bank_transfer",
            "card",
        }:
            raise ValueError(
                "Payment is not an external payment."
            )

        if payment.get("payment_status") not in {
            "pending",
            "processing",
        }:
            raise ValueError(
                "Payment cannot accept an external reference."
            )

        if (
            not provider_reference
            or not str(provider_reference).strip()
        ):
            raise ValueError(
                "Provider reference is required."
            )

        provider_reference = str(
            provider_reference
        ).strip()

        if len(provider_reference) > 128:
            raise ValueError(
                "Provider reference is too long."
            )

        provider = payment["payment_method"]

        existing_response = (
            PaymentService._client()
            .table("payment_transactions")
            .select("*")
            .eq("payment_id", payment_id)
            .eq("provider", provider)
            .execute()
        )

        existing_transactions = (
            existing_response.data or []
        )

        transaction = None

        for existing in existing_transactions:
            saved_reference = (
                existing.get("response_payload") or {}
            ).get("provider_reference")

            if saved_reference == provider_reference:
                transaction = existing
                break

            if saved_reference:
                raise ValueError(
                    "A different provider reference is already recorded."
                )

        if transaction is None:
            transaction_payload = {
                "payment_id": payment_id,
                "provider": provider,
                "payment_environment": payment.get(
                    "payment_environment"
                ),
                "transaction_status": "pending",
                "amount": payment["amount"],
                "request_payload": {},
                "response_payload": {
                    "provider_reference": provider_reference,
                    "recorded_by": user_id,
                    "recorded_at": PaymentService._now(),
                    "verification_status": "awaiting_verification",
                },
                "callback_payload": {},
            }

            response = (
                PaymentService._client()
                .table("payment_transactions")
                .insert(transaction_payload)
                .execute()
            )

            transaction = PaymentService._single(
                response
            )

            if not transaction:
                raise ValueError(
                    "Unable to record external payment."
                )

        # Keep the payment open. Do not call _settle here.
        # A card/bank reference alone cannot prove that funds arrived.
        if payment.get("payment_status") == "pending":
            (
                PaymentService._client()
                .table("payments")
                .update({
                    "payment_status": "processing",
                })
                .eq("id", payment_id)
                .eq("hospital_id", hospital_id)
                .eq("payment_status", "pending")
                .execute()
            )

        return {
            "payment_id": payment_id,
            "transaction_id": transaction.get("id"),
            "provider": provider,
            "provider_reference": provider_reference,
            "payment_status": "processing",
            "verification_status": "awaiting_verification",
            "message": (
                "Reference recorded. The invoice remains outstanding "
                "until payment is verified."
            ),
        }

    # ========================================================
    # REFUNDS
    # ========================================================

    @staticmethod
    def request_refund(
        hospital_id,
        user_id,
        payment_id,
        amount,
        reason,
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id,
        )

        if payment.get("payment_status") not in {
            "paid",
            "partially_refunded",
        }:
            raise ValueError(
                "Payment cannot be refunded."
            )

        amount = PaymentService._amount(amount)

        if not reason or not str(reason).strip():
            raise ValueError(
                "Refund reason is required."
            )

        existing = (
            PaymentService._client()
            .table("payment_refunds")
            .select("amount, refund_status")
            .eq("payment_id", payment_id)
            .execute()
        ).data or []

        committed = sum(
            (
                Decimal(str(refund["amount"]))
                for refund in existing
                if refund["refund_status"]
                in PaymentService.REFUND_COMMITTED_STATUSES
            ),
            Decimal("0.00"),
        )

        remaining = (
            Decimal(str(payment["amount"])) - committed
        )

        if amount > remaining:
            raise ValueError(
                "Refund exceeds the remaining refundable amount."
            )

        payload = {
            "payment_id": payment_id,
            "amount": float(amount),
            "currency": "KES",
            "refund_status": "requested",
            "reason": str(reason).strip(),
            "requested_by": user_id,
            "metadata": {},
        }

        response = (
            PaymentService._client()
            .table("payment_refunds")
            .insert(payload)
            .execute()
        )

        refund = PaymentService._single(response)

        if not refund:
            raise ValueError(
                "Unable to create refund request."
            )

        return refund

    @staticmethod
    def process_refund(
        hospital_id,
        user_id,
        refund_id,
        decision,
        provider_reference=None,
    ):
        if decision not in {
            "processing",
            "completed",
            "rejected",
            "failed",
        }:
            raise ValueError(
                "Invalid refund decision."
            )

        if decision == "completed":
            if (
                not provider_reference
                or not str(provider_reference).strip()
            ):
                raise ValueError(
                    "A verified refund provider reference is required."
                )

            provider_reference = str(
                provider_reference
            ).strip()

            if len(provider_reference) > 128:
                raise ValueError(
                    "Refund provider reference is too long."
                )

        response = PaymentService._client().rpc(
            "process_payment_refund_atomic",
            {
                "p_hospital_id": hospital_id,
                "p_refund_id": refund_id,
                "p_user_id": user_id,
                "p_decision": decision,
                "p_provider_reference": provider_reference,
            },
        ).execute()

        result = response.data

        if isinstance(result, dict) and result.get("success") is False:
            raise ValueError(
                result.get(
                    "message",
                    "Refund processing failed.",
                )
            )

        return result
