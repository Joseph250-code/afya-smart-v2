
import base64
import json
import re
from datetime import datetime, timezone
from decimal import Decimal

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
    def _money(value):
        try:
            amount = Decimal(str(value)).quantize(Decimal("0.01"))
        except Exception:
            raise ValueError("Invalid payment amount")

        if not amount.is_finite() or amount <= 0:
            raise ValueError("Payment amount must be positive")

        if amount > Decimal("10000000"):
            raise ValueError("Payment amount exceeds the allowed limit")

        return amount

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
    def _invoice(hospital_id, invoice_id):
        response = (
            PaymentService._client()
            .table("invoices")
            .select("*, patients(id, profile_id)")
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice = PaymentService._single(response)

        if not invoice:
            raise ValueError("Invoice not found")

        return invoice

    @staticmethod
    def _environment():
        environment = current_app.config.get("MPESA_ENVIRONMENT")

        if environment not in {"sandbox", "production"}:
            raise ValueError("Invalid M-Pesa environment")

        return environment

    @staticmethod
    def create_payment(hospital_id, user_id, data):
        invoice_id = data.get("invoice_id")

        if not invoice_id:
            raise ValueError("invoice_id is required")

        invoice = PaymentService._invoice(
            hospital_id,
            invoice_id
        )

        patient = invoice.get("patients") or {}

        if patient.get("profile_id") != user_id:
            raise ValueError("You can only pay your own invoice")

        if invoice["invoice_status"] not in {
            "issued",
            "partially_paid"
        }:
            raise ValueError("Invoice is not open for payment")

        outstanding = PaymentService._money(
            invoice["balance_due"]
        )

        amount = PaymentService._money(
            data.get("amount", outstanding)
        )

        if amount > outstanding:
            raise ValueError("Payment exceeds the outstanding balance")

        payment_method = str(
            data.get("payment_method", "")
        ).strip().lower()

        allowed_methods = {
            "mpesa",
            "cash",
            "bank_transfer",
            "card"
        }

        if payment_method not in allowed_methods:
            raise ValueError("Invalid payment method")

        environment = (
            PaymentService._environment()
            if payment_method == "mpesa"
            else "sandbox"
        )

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
                if (
                    existing_payment["invoice_id"] != invoice_id
                    or existing_payment["patient_profile_id"] != user_id
                    or Decimal(str(existing_payment["amount"])) != amount
                    or existing_payment["payment_method"] != payment_method
                ):
                    raise ValueError(
                        "Idempotency key was already used for another payment"
                    )

                return existing_payment

        item_response = (
            PaymentService._client()
            .table("invoice_items")
            .select("service_type, service_reference_id")
            .eq("invoice_id", invoice_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        items = item_response.data or []

        service_types = {
            item["service_type"]
            for item in items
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
            "patient_profile_id": user_id,
            "service_type": service_type,
            "service_reference_id": service_reference_id,
            "amount": float(amount),
            "currency": "KES",
            "payment_method": payment_method,
            "payment_environment": environment,
            "payment_status": "pending",
            "idempotency_key": idempotency_key,
            "description": data.get("description") or invoice.get("description"),
            "metadata": {},
            "created_by": user_id
        }

        result = (
            PaymentService._client()
            .table("payments")
            .insert(payload)
            .execute()
        )

        payment = PaymentService._single(result)

        if not payment:
            raise ValueError("Unable to create payment")

        return payment

    @staticmethod
    def create_staff_payment(hospital_id, user_id, data):
        invoice_id = data.get("invoice_id")

        if not invoice_id:
            raise ValueError("invoice_id is required")

        invoice = PaymentService._invoice(
            hospital_id,
            invoice_id
        )

        patient = invoice.get("patients") or {}

        if not patient.get("profile_id"):
            raise ValueError("Invoice patient profile was not found")

        return PaymentService.create_payment(
            hospital_id,
            patient["profile_id"],
            data
        )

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
    def _format_phone(phone):
        phone = re.sub(r"\D", "", str(phone))

        if phone.startswith("0") and len(phone) == 10:
            phone = "254" + phone[1:]

        if len(phone) == 9 and phone[0] in {"7", "1"}:
            phone = "254" + phone

        if not re.fullmatch(r"254[17]\d{8}", phone):
            raise ValueError("Enter a valid Kenyan M-Pesa phone number")

        return phone

    @staticmethod
    def _daraja_access_token():
        key = current_app.config.get("MPESA_CONSUMER_KEY")
        secret = current_app.config.get("MPESA_CONSUMER_SECRET")
        base_url = current_app.config.get("MPESA_BASE_URL")

        if not key or not secret or not base_url:
            raise ValueError("M-Pesa credentials are not configured")

        credentials = base64.b64encode(
            f"{key}:{secret}".encode()
        ).decode()

        response = requests.get(
            f"{base_url}/oauth/v1/generate?grant_type=client_credentials",
            headers={"Authorization": f"Basic {credentials}"},
            timeout=30
        )

        response.raise_for_status()

        token = response.json().get("access_token")

        if not token:
            raise ValueError("Unable to obtain M-Pesa access token")

        return token

    @staticmethod
    def _timestamp():
        return datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")

    @staticmethod
    def _password(timestamp):
        shortcode = current_app.config.get("MPESA_SHORTCODE")
        passkey = current_app.config.get("MPESA_PASSKEY")

        if not shortcode or not passkey:
            raise ValueError("M-Pesa shortcode or passkey is missing")

        return base64.b64encode(
            f"{shortcode}{passkey}{timestamp}".encode()
        ).decode()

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
            raise ValueError("You cannot pay another patient's invoice")

        if payment["payment_method"] != "mpesa":
            raise ValueError("This payment is not an M-Pesa payment")

        if payment["payment_status"] != "pending":
            raise ValueError("Payment is not awaiting payment")

        if payment["payment_environment"] != PaymentService._environment():
            raise ValueError("Payment environment mismatch")

        amount_decimal = Decimal(str(payment["amount"]))

        if amount_decimal != amount_decimal.to_integral_value():
            raise ValueError("M-Pesa STK Push requires a whole KES amount")

        amount = int(amount_decimal)

        if amount < 1:
            raise ValueError("M-Pesa amount must be at least KES 1")

        phone = PaymentService._format_phone(phone_number)

        timestamp = PaymentService._timestamp()
        shortcode = current_app.config.get("MPESA_SHORTCODE")
        base_url = current_app.config.get("MPESA_BASE_URL")
        callback_url = current_app.config.get("MPESA_CALLBACK_URL")
        transaction_type = current_app.config.get(
            "MPESA_TRANSACTION_TYPE"
        )

        if not callback_url:
            raise ValueError("M-Pesa callback URL is not configured")

        callback_token = current_app.config.get("MPESA_CALLBACK_TOKEN")

        if callback_token:
            separator = "&" if "?" in callback_url else "?"
            callback_url = (
                f"{callback_url}{separator}token={callback_token}"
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
            "TransactionDesc": "Afya Smart invoice payment"
        }

        response = requests.post(
            f"{base_url}/mpesa/stkpush/v1/processrequest",
            json=payload,
            headers={
                "Authorization": (
                    f"Bearer {PaymentService._daraja_access_token()}"
                ),
                "Content-Type": "application/json"
            },
            timeout=30
        )

        response.raise_for_status()
        result = response.json()

        checkout_id = result.get("CheckoutRequestID")

        if not checkout_id:
            raise ValueError(
                result.get(
                    "errorMessage",
                    "M-Pesa did not return a checkout request ID"
                )
            )

        PaymentService._client().table(
            "payment_transactions"
        ).insert({
            "payment_id": payment_id,
            "provider": "daraja",
            "payment_environment": payment["payment_environment"],
            "transaction_status": "pending",
            "merchant_request_id": result.get("MerchantRequestID"),
            "checkout_request_id": checkout_id,
            "phone_number": phone,
            "amount": amount,
            "request_payload": {
                "phone_number": phone,
                "amount": amount,
                "timestamp": timestamp
            },
            "response_payload": result,
            "callback_payload": {}
        }).execute()

        PaymentService._client().table(
            "payments"
        ).update({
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
            "checkout_request_id": checkout_id,
            "merchant_request_id": result.get("MerchantRequestID"),
            "customer_message": result.get("CustomerMessage"),
            "environment": payment["payment_environment"]
        }

    @staticmethod
    def _settle(hospital_id, payment_id, provider_reference=None):
        result = PaymentService._client().rpc(
            "settle_invoice_payment",
            {
                "p_payment_id": payment_id,
                "p_hospital_id": hospital_id,
                "p_provider_reference": provider_reference
            }
        ).execute()

        return result.data

    @staticmethod
    def process_mpesa_callback(callback):
        body = callback.get("Body", {})
        stk = body.get("stkCallback", {})

        checkout_id = stk.get("CheckoutRequestID")

        if not checkout_id:
            raise ValueError("Missing M-Pesa checkout request ID")

        response = (
            PaymentService._client()
            .table("payment_transactions")
            .select("*")
            .eq("provider", "daraja")
            .eq("checkout_request_id", checkout_id)
            .limit(1)
            .execute()
        )

        transaction = PaymentService._single(response)

        if not transaction:
            raise ValueError("Unknown M-Pesa transaction")

        if transaction["transaction_status"] == "successful":
            return {"message": "Transaction already processed"}

        payment_response = (
            PaymentService._client()
            .table("payments")
            .select("*")
            .eq("id", transaction["payment_id"])
            .limit(1)
            .execute()
        )

        payment = PaymentService._single(payment_response)

        if not payment:
            raise ValueError("Payment linked to transaction was not found")

        if payment["payment_environment"] != transaction["payment_environment"]:
            raise ValueError("M-Pesa transaction environment mismatch")

        result_code = str(stk.get("ResultCode", ""))
        result_description = stk.get("ResultDesc", "")
        successful = result_code == "0"

        metadata = {}

        for item in stk.get(
            "CallbackMetadata", {}
        ).get("Item", []):
            if item.get("Name"):
                metadata[item["Name"]] = item.get("Value")

        receipt = metadata.get("MpesaReceiptNumber")

        if successful:
            callback_amount = metadata.get("Amount")

            if callback_amount is None or not receipt:
                raise ValueError("Successful callback is missing payment details")

            if Decimal(str(callback_amount)) != Decimal(str(transaction["amount"])):
                raise ValueError("M-Pesa callback amount does not match")

            if Decimal(str(callback_amount)) != Decimal(str(payment["amount"])):
                raise ValueError("Callback amount does not match payment")

        transaction_status = "successful" if successful else "failed"

        PaymentService._client().table(
            "payment_transactions"
        ).update({
            "transaction_status": transaction_status,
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

        if successful:
            settlement = PaymentService._settle(
                payment["hospital_id"],
                payment["id"],
                receipt
            )

            return {
                "message": "M-Pesa payment confirmed",
                "settlement": settlement
            }

        PaymentService._client().table(
            "payments"
        ).update({
            "payment_status": "failed"
        }).eq(
            "id",
            payment["id"]
        ).eq(
            "hospital_id",
            payment["hospital_id"]
        ).eq(
            "payment_status",
            "processing"
        ).execute()

        return {
            "message": "M-Pesa payment failed",
            "payment_status": "failed",
            "result_description": result_description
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

        metadata = {
            "cash_confirmation_reference": reference,
            "cash_confirmed_at": datetime.now(
                timezone.utc
            ).isoformat(),
            "cash_confirmed_by": user_id
        }

        PaymentService._client().table(
            "payments"
        ).update({
            "metadata": metadata,
            "confirmed_by": user_id
        }).eq(
            "id",
            payment_id
        ).eq(
            "hospital_id",
            hospital_id
        ).execute()

        return PaymentService._settle(
            hospital_id,
            payment_id,
            reference
        )
