
import base64
import json
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

import requests
from flask import current_app

from ..extensions import get_supabase_admin


class PaymentService:

    @staticmethod
    def _client():
        return get_supabase_admin()

    @staticmethod
    def _single(response):
        if not response.data:
            return None

        if isinstance(response.data, list):
            return response.data[0]

        return response.data

    @staticmethod
    def _amount(value):
        try:
            amount = Decimal(str(value))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Invalid payment amount")

        if not amount.is_finite() or amount <= 0:
            raise ValueError("Payment amount must be positive")

        if amount != amount.quantize(Decimal("0.01")):
            raise ValueError("Payment amount cannot have more than two decimal places")

        if amount > Decimal("1000000"):
            raise ValueError("Payment amount exceeds the allowed limit")

        return float(amount)

    @staticmethod
    def _required(data, field):
        value = data.get(field)

        if value is None or str(value).strip() == "":
            raise ValueError(f"{field} is required")

        return str(value).strip()

    @staticmethod
    def _environment():
        environment = current_app.config["MPESA_ENVIRONMENT"]

        if environment not in {"sandbox", "production"}:
            raise ValueError("Invalid M-Pesa environment")

        return environment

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
            raise ValueError("Payment not found")

        return payment

    @staticmethod
    def _profile_exists(profile_id):
        response = (
            PaymentService._client()
            .table("profiles")
            .select("id")
            .eq("id", profile_id)
            .limit(1)
            .execute()
        )

        return PaymentService._single(response) is not None

    @staticmethod
    def create_payment(hospital_id, user_id, data):
        patient_profile_id = data.get("patient_profile_id", user_id)

        if not PaymentService._profile_exists(patient_profile_id):
            raise ValueError("Patient profile not found")

        amount = PaymentService._amount(data.get("amount"))

        service_type = PaymentService._required(
            data,
            "service_type"
        )

        payment_method = PaymentService._required(
            data,
            "payment_method"
        ).lower()

        allowed_services = {
            "appointment",
            "consultation",
            "laboratory",
            "prescription",
            "pharmacy",
            "other"
        }

        allowed_methods = {
            "mpesa",
            "cash",
            "bank_transfer",
            "card"
        }

        if service_type not in allowed_services:
            raise ValueError("Invalid service type")

        if payment_method not in allowed_methods:
            raise ValueError("Invalid payment method")

        if payment_method == "mpesa":
            environment = PaymentService._environment()
        else:
            environment = "sandbox"

        idempotency_key = data.get("idempotency_key")

        if idempotency_key:
            idempotency_key = str(idempotency_key).strip()

            if len(idempotency_key) > 128:
                raise ValueError("Idempotency key is too long")

            existing = (
                PaymentService._client()
                .table("payments")
                .select("*")
                .eq("hospital_id", hospital_id)
                .eq("idempotency_key", idempotency_key)
                .limit(1)
                .execute()
            )

            existing_payment = PaymentService._single(existing)

            if existing_payment:
                return existing_payment

        payload = {
            "hospital_id": hospital_id,
            "patient_profile_id": patient_profile_id,
            "service_type": service_type,
            "service_reference_id": data.get(
                "service_reference_id"
            ),
            "amount": amount,
            "currency": "KES",
            "payment_method": payment_method,
            "payment_environment": environment,
            "payment_status": "pending",
            "idempotency_key": idempotency_key,
            "description": data.get("description"),
            "metadata": data.get("metadata") or {},
            "created_by": user_id
        }

        response = (
            PaymentService._client()
            .table("payments")
            .insert(payload)
            .execute()
        )

        payment = PaymentService._single(response)

        if not payment:
            raise ValueError("Unable to create payment")

        return payment

    @staticmethod
    def get_payment(hospital_id, payment_id):
        payment = PaymentService._payment(
            hospital_id,
            payment_id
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
        limit=100
    ):
        try:
            limit = max(1, min(int(limit), 500))
        except (TypeError, ValueError):
            raise ValueError("Invalid payment limit")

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
                patient_profile_id
            )

        if payment_status:
            query = query.eq(
                "payment_status",
                payment_status
            )

        return query.execute().data or []

    @staticmethod
    def _daraja_access_token():
        consumer_key = current_app.config["MPESA_CONSUMER_KEY"]
        consumer_secret = current_app.config["MPESA_CONSUMER_SECRET"]
        base_url = current_app.config["MPESA_BASE_URL"]

        if not consumer_key or not consumer_secret or not base_url:
            raise ValueError("M-Pesa credentials are not configured")

        credentials = base64.b64encode(
            f"{consumer_key}:{consumer_secret}".encode()
        ).decode()

        response = requests.get(
            f"{base_url}/oauth/v1/generate?grant_type=client_credentials",
            headers={
                "Authorization": f"Basic {credentials}"
            },
            timeout=30
        )

        response.raise_for_status()

        token = response.json().get("access_token")

        if not token:
            raise ValueError("Unable to obtain M-Pesa access token")

        return token

    @staticmethod
    def _format_phone(phone):
        phone = re.sub(r"\D", "", str(phone))

        if phone.startswith("0") and len(phone) == 10:
            phone = "254" + phone[1:]

        if phone.startswith("7") or phone.startswith("1"):
            if len(phone) == 9:
                phone = "254" + phone

        if not re.fullmatch(r"254[17]\d{8}", phone):
            raise ValueError("Enter a valid Kenyan M-Pesa phone number")

        return phone

    @staticmethod
    def _timestamp():
        return datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")

    @staticmethod
    def _password(timestamp):
        shortcode = current_app.config["MPESA_SHORTCODE"]
        passkey = current_app.config["MPESA_PASSKEY"]

        if not shortcode or not passkey:
            raise ValueError("M-Pesa shortcode or passkey is missing")

        raw = f"{shortcode}{passkey}{timestamp}"

        return base64.b64encode(raw.encode()).decode()

    @staticmethod
    def initiate_stk_push(
        hospital_id,
        user_id,
        payment_id,
        phone_number
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id
        )

        if payment["patient_profile_id"] != user_id:
            raise ValueError("You cannot pay for another patient's payment")

        if payment["payment_method"] != "mpesa":
            raise ValueError("This payment is not an M-Pesa payment")

        if payment["payment_status"] not in {"pending", "failed"}:
            raise ValueError("This payment cannot accept another STK request")

        environment = payment["payment_environment"]

        if environment != PaymentService._environment():
            raise ValueError("Payment environment mismatch")

        phone = PaymentService._format_phone(phone_number)
        amount = int(Decimal(str(payment["amount"])).to_integral_value())

        if amount < 1:
            raise ValueError("M-Pesa amount must be at least KES 1")

        timestamp = PaymentService._timestamp()
        shortcode = current_app.config["MPESA_SHORTCODE"]
        base_url = current_app.config["MPESA_BASE_URL"]
        transaction_type = current_app.config[
            "MPESA_TRANSACTION_TYPE"
        ]
        callback_url = current_app.config["MPESA_CALLBACK_URL"]

        if not callback_url:
            raise ValueError("M-Pesa callback URL is not configured")

        callback_token = current_app.config.get("MPESA_CALLBACK_TOKEN")

        if callback_token:
            separator = "&" if "?" in callback_url else "?"
            callback_url = (
                f"{callback_url}{separator}token={callback_token}"
            )

        password = PaymentService._password(timestamp)
        access_token = PaymentService._daraja_access_token()

        payload = {
            "BusinessShortCode": shortcode,
            "Password": password,
            "Timestamp": timestamp,
            "TransactionType": transaction_type,
            "Amount": amount,
            "PartyA": phone,
            "PartyB": shortcode,
            "PhoneNumber": phone,
            "CallBackURL": callback_url,
            "AccountReference": str(payment_id)[:12],
            "TransactionDesc": (
                payment.get("description") or "Afya Smart payment"
            )[:100]
        }

        response = requests.post(
            f"{base_url}/mpesa/stkpush/v1/processrequest",
            json=payload,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json"
            },
            timeout=30
        )

        response.raise_for_status()
        result = response.json()

        checkout_request_id = result.get("CheckoutRequestID")
        merchant_request_id = result.get("MerchantRequestID")

        if not checkout_request_id:
            raise ValueError(
                result.get(
                    "errorMessage",
                    "M-Pesa did not return a checkout request ID"
                )
            )

        transaction = {
            "payment_id": payment_id,
            "provider": "daraja",
            "payment_environment": environment,
            "transaction_status": "pending",
            "merchant_request_id": merchant_request_id,
            "checkout_request_id": checkout_request_id,
            "phone_number": phone,
            "amount": amount,
            "request_payload": {
                "phone_number": phone,
                "amount": amount,
                "timestamp": timestamp
            },
            "response_payload": result,
            "callback_payload": {}
        }

        PaymentService._client().table(
            "payment_transactions"
        ).insert(transaction).execute()

        PaymentService._client().table("payments").update({
            "payment_status": "processing"
        }).eq(
            "id",
            payment_id
        ).eq(
            "hospital_id",
            hospital_id
        ).execute()

        return {
            "payment_id": payment_id,
            "checkout_request_id": checkout_request_id,
            "merchant_request_id": merchant_request_id,
            "response_description": result.get(
                "ResponseDescription"
            ),
            "customer_message": result.get("CustomerMessage"),
            "environment": environment
        }

    @staticmethod
    def process_mpesa_callback(callback):
        body = callback.get("Body", {})
        stk = body.get("stkCallback", {})

        checkout_request_id = stk.get("CheckoutRequestID")

        if not checkout_request_id:
            raise ValueError("Missing checkout request ID")

        response = (
            PaymentService._client()
            .table("payment_transactions")
            .select("*")
            .eq("provider", "daraja")
            .eq("checkout_request_id", checkout_request_id)
            .limit(1)
            .execute()
        )

        transaction = PaymentService._single(response)

        if not transaction:
            raise ValueError("Unknown M-Pesa transaction")

        if transaction["transaction_status"] in {
            "successful",
            "failed",
            "cancelled"
        }:
            return {"message": "Transaction already processed"}

        payment_id = transaction["payment_id"]
        result_code = str(stk.get("ResultCode", ""))
        result_description = stk.get("ResultDesc", "")

        successful = result_code == "0"

        callback_metadata = {}

        for item in stk.get("CallbackMetadata", {}).get("Item", []):
            name = item.get("Name")

            if name:
                callback_metadata[name] = item.get("Value")

        receipt = callback_metadata.get("MpesaReceiptNumber")

        if successful and not receipt:
            raise ValueError("Successful callback is missing M-Pesa receipt")

        if successful:
            callback_amount = callback_metadata.get("Amount")

            if callback_amount is None:
                raise ValueError("Successful callback is missing amount")

            if Decimal(str(callback_amount)) != Decimal(
                str(transaction["amount"])
            ):
                raise ValueError("M-Pesa callback amount does not match")

        status = "successful" if successful else "failed"

        PaymentService._client().table(
            "payment_transactions"
        ).update({
            "transaction_status": status,
            "mpesa_receipt_number": receipt,
            "result_code": result_code,
            "result_description": result_description,
            "callback_payload": callback,
            "callback_received_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "processed_at": datetime.now(
                timezone.utc
            ).isoformat()
        }).eq(
            "id",
            transaction["id"]
        ).execute()

        payment_update = {
            "payment_status": "paid" if successful else "failed"
        }

        if successful:
            payment_update["paid_at"] = datetime.now(
                timezone.utc
            ).isoformat()

        PaymentService._client().table("payments").update(
            payment_update
        ).eq(
            "id",
            payment_id
        ).eq(
            "payment_environment",
            transaction["payment_environment"]
        ).execute()

        return {
            "message": "M-Pesa callback processed",
            "payment_status": payment_update["payment_status"]
        }

    @staticmethod
    def confirm_cash_payment(
        hospital_id,
        user_id,
        payment_id,
        reference=None
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id
        )

        if payment["payment_method"] != "cash":
            raise ValueError("Payment is not a cash payment")

        if payment["payment_status"] != "pending":
            raise ValueError("Cash payment is not pending")

        now = datetime.now(timezone.utc).isoformat()

        PaymentService._client().table("payments").update({
            "payment_status": "paid",
            "confirmed_by": user_id,
            "paid_at": now,
            "metadata": {
                **(payment.get("metadata") or {}),
                "cash_confirmation_reference": reference,
                "cash_confirmed_at": now
            }
        }).eq(
            "id",
            payment_id
        ).eq(
            "hospital_id",
            hospital_id
        ).execute()

        return {"payment_id": payment_id, "payment_status": "paid"}

    @staticmethod
    def record_external_payment(
        hospital_id,
        user_id,
        payment_id,
        provider_reference
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id
        )

        if payment["payment_method"] not in {
            "bank_transfer",
            "card"
        }:
            raise ValueError("Payment is not an external payment")

        if payment["payment_status"] != "pending":
            raise ValueError("Payment is not pending")

        provider = payment["payment_method"]

        transaction = {
            "payment_id": payment_id,
            "provider": provider,
            "payment_environment": payment["payment_environment"],
            "transaction_status": "pending",
            "amount": payment["amount"],
            "request_payload": {},
            "response_payload": {
                "provider_reference": provider_reference
            },
            "callback_payload": {}
        }

        result = (
            PaymentService._client()
            .table("payment_transactions")
            .insert(transaction)
            .execute()
        )

        return PaymentService._single(result)

    @staticmethod
    def request_refund(
        hospital_id,
        user_id,
        payment_id,
        amount,
        reason
    ):
        payment = PaymentService._payment(
            hospital_id,
            payment_id
        )

        if payment["payment_status"] not in {
            "paid",
            "partially_refunded"
        }:
            raise ValueError("Payment cannot be refunded")

        amount = PaymentService._amount(amount)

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
                if refund["refund_status"] in {
                    "requested",
                    "processing",
                    "completed"
                }
            ),
            Decimal("0")
        )

        remaining = (
            Decimal(str(payment["amount"])) - committed
        )

        if Decimal(str(amount)) > remaining:
            raise ValueError("Refund exceeds the remaining paid amount")

        payload = {
            "payment_id": payment_id,
            "amount": amount,
            "currency": "KES",
            "refund_status": "requested",
            "reason": reason,
            "requested_by": user_id,
            "metadata": {}
        }

        response = (
            PaymentService._client()
            .table("payment_refunds")
            .insert(payload)
            .execute()
        )

        refund = PaymentService._single(response)

        if not refund:
            raise ValueError("Unable to create refund request")

        return refund

    @staticmethod
    def process_refund(
        hospital_id,
        user_id,
        refund_id,
        decision,
        provider_reference=None
    ):
        response = (
            PaymentService._client()
            .table("payment_refunds")
            .select("*, payments!inner(hospital_id, payment_status, amount)")
            .eq("id", refund_id)
            .eq("payments.hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        refund = PaymentService._single(response)

        if not refund:
            raise ValueError("Refund request not found")

        if refund["refund_status"] not in {
            "requested",
            "processing"
        }:
            raise ValueError("Refund has already been processed")

        if decision not in {"processing", "completed", "rejected", "failed"}:
            raise ValueError("Invalid refund decision")

        PaymentService._client().table("payment_refunds").update({
            "refund_status": decision,
            "processed_by": user_id,
            "processed_at": datetime.now(
                timezone.utc
            ).isoformat() if decision in {
                "completed",
                "rejected",
                "failed"
            } else None,
            "provider_reference": provider_reference
        }).eq(
            "id",
            refund_id
        ).execute()

        if decision == "completed":
            payment_id = refund["payment_id"]

            payment = PaymentService._payment(
                hospital_id,
                payment_id
            )

            all_refunds = (
                PaymentService._client()
                .table("payment_refunds")
                .select("amount, refund_status")
                .eq("payment_id", payment_id)
                .execute()
            ).data or []

            completed = sum(
                (
                    Decimal(str(item["amount"]))
                    for item in all_refunds
                    if item["refund_status"] == "completed"
                ),
                Decimal("0")
            )

            payment_amount = Decimal(str(payment["amount"]))

            status = (
                "refunded"
                if completed >= payment_amount
                else "partially_refunded"
            )

            PaymentService._client().table("payments").update({
                "payment_status": status
            }).eq(
                "id",
                payment_id
            ).eq(
                "hospital_id",
                hospital_id
            ).execute()

        return {
            "refund_id": refund_id,
            "refund_status": decision
        }

