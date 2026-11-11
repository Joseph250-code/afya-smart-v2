
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from secrets import token_hex
from uuid import UUID

from ..extensions import get_supabase_admin


class BillingService:

    VALID_INVOICE_STATUSES = {
        "draft",
        "issued",
        "partially_paid",
        "paid",
        "overdue",
        "cancelled",
    }

    VALID_SERVICE_TYPES = {
        "appointment",
        "consultation",
        "laboratory",
        "prescription",
        "pharmacy",
        "other",
    }

    OPEN_INVOICE_STATUSES = {
        "issued",
        "partially_paid",
        "overdue",
    }

    MAX_INVOICE_AMOUNT = Decimal("10000000.00")
    MAX_INVOICE_ITEMS = 100
    MAX_QUANTITY = Decimal("100000")
    MONEY_PLACES = Decimal("0.01")

    @staticmethod
    def _client():
        client = get_supabase_admin()

        if client is None:
            raise RuntimeError(
                "Database connection is unavailable"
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
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _decimal(value, field_name="amount"):
        try:
            amount = Decimal(str(value))

        except (InvalidOperation, TypeError, ValueError):
            raise ValueError(
                f"Invalid {field_name}"
            )

        if not amount.is_finite():
            raise ValueError(
                f"Invalid {field_name}"
            )

        return amount

    @staticmethod
    def _money(value):
        amount = BillingService._decimal(
            value,
            "monetary amount",
        )

        try:
            amount = amount.quantize(
                BillingService.MONEY_PLACES,
                rounding=ROUND_HALF_UP,
            )

        except InvalidOperation:
            raise ValueError(
                "Invalid monetary amount"
            )

        if amount < 0:
            raise ValueError(
                "Amount cannot be negative"
            )

        if amount > BillingService.MAX_INVOICE_AMOUNT:
            raise ValueError(
                "Monetary amount exceeds the allowed limit"
            )

        return amount

    @staticmethod
    def _limit(value):
        try:
            limit = int(value)

        except (TypeError, ValueError):
            raise ValueError(
                "Invalid result limit"
            )

        if limit < 1 or limit > 500:
            raise ValueError(
                "Result limit must be between 1 and 500"
            )

        return limit

    @staticmethod
    def _uuid(value, field_name):
        if not value:
            raise ValueError(
                f"{field_name} is required"
            )

        try:
            return str(UUID(str(value)))

        except (ValueError, TypeError, AttributeError):
            raise ValueError(
                f"Invalid {field_name}"
            )

    @staticmethod
    def _invoice_number():
        timestamp = datetime.now(
            timezone.utc
        ).strftime("%Y%m%d")

        return (
            f"INV-{timestamp}-{token_hex(4).upper()}"
        )

    @staticmethod
    def _validate_due_date(value):
        if value is None:
            return None

        value = str(value).strip()

        if not value:
            return None

        try:
            normalized = value.replace(
                "Z",
                "+00:00",
            )

            parsed = datetime.fromisoformat(
                normalized
            )

        except (ValueError, TypeError):
            raise ValueError(
                "Invalid invoice due date"
            )

        if parsed.tzinfo is None:
            raise ValueError(
                "Invoice due date must include a timezone"
            )

        return parsed.astimezone(
            timezone.utc
        ).isoformat()

    @staticmethod
    def _patient(hospital_id, patient_id):
        patient_id = BillingService._uuid(
            patient_id,
            "patient_id",
        )

        response = (
            BillingService._client()
            .table("patients")
            .select(
                "id, hospital_id, profile_id, patient_number, patient_status"
            )
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        patient = BillingService._single(
            response
        )

        if not patient:
            raise ValueError(
                "Patient not found in this hospital"
            )

        if patient.get("patient_status") != "active":
            raise ValueError(
                "Patient account is not active"
            )

        return patient

    @staticmethod
    def _invoice(hospital_id, invoice_id):
        invoice_id = BillingService._uuid(
            invoice_id,
            "invoice_id",
        )

        response = (
            BillingService._client()
            .table("invoices")
            .select("*")
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice = BillingService._single(
            response
        )

        if not invoice:
            raise ValueError(
                "Invoice not found"
            )

        return invoice

    @staticmethod
    def _items(hospital_id, invoice_id):
        response = (
            BillingService._client()
            .table("invoice_items")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("invoice_id", invoice_id)
            .order("created_at")
            .execute()
        )

        return response.data or []

    @staticmethod
    def _calculate_items(items):
        if not isinstance(items, list) or not items:
            raise ValueError(
                "At least one invoice item is required"
            )

        if len(items) > BillingService.MAX_INVOICE_ITEMS:
            raise ValueError(
                "An invoice cannot contain more than 100 items"
            )

        calculated = []
        subtotal = Decimal("0.00")

        for item in items:
            if not isinstance(item, dict):
                raise ValueError(
                    "Invalid invoice item"
                )

            description = str(
                item.get("description", "")
            ).strip()

            if not description or len(description) > 500:
                raise ValueError(
                    "Invoice item description must contain 1 to 500 characters"
                )

            service_type = str(
                item.get("service_type", "other")
            ).strip().lower()

            if service_type not in BillingService.VALID_SERVICE_TYPES:
                raise ValueError(
                    "Invalid invoice service type"
                )

            quantity = BillingService._decimal(
                item.get("quantity", 1),
                "invoice quantity",
            )

            if quantity <= 0:
                raise ValueError(
                    "Invoice quantity must be positive"
                )

            if quantity > BillingService.MAX_QUANTITY:
                raise ValueError(
                    "Invoice quantity exceeds the allowed limit"
                )

            unit_price = BillingService._money(
                item.get("unit_price")
            )

            if unit_price <= 0:
                raise ValueError(
                    "Unit price must be positive"
                )

            line_total = (
                quantity * unit_price
            ).quantize(
                BillingService.MONEY_PLACES,
                rounding=ROUND_HALF_UP,
            )

            if not line_total.is_finite():
                raise ValueError(
                    "Invalid invoice line total"
                )

            subtotal += line_total

            if subtotal > BillingService.MAX_INVOICE_AMOUNT:
                raise ValueError(
                    "Invoice subtotal exceeds the allowed limit"
                )

            reference_id = item.get(
                "service_reference_id"
            )

            if reference_id:
                reference_id = BillingService._uuid(
                    reference_id,
                    "service_reference_id",
                )

            calculated.append({
                "service_type": service_type,
                "service_reference_id": reference_id,
                "description": description,
                "quantity": float(quantity),
                "unit_price": float(unit_price),
                "line_total": float(line_total),
            })

        return calculated, subtotal

    @staticmethod
    def create_invoice(hospital_id, user_id, data):
        if not isinstance(data, dict):
            raise ValueError(
                "Invoice data must be a valid object"
            )

        if not hospital_id:
            raise ValueError(
                "Hospital identification is required"
            )

        if not user_id:
            raise ValueError(
                "Authenticated user is required"
            )

        patient = BillingService._patient(
            hospital_id,
            data.get("patient_id"),
        )

        items, subtotal = BillingService._calculate_items(
            data.get("items")
        )

        tax_amount = BillingService._money(
            data.get("tax_amount", 0)
        )

        total = (
            subtotal + tax_amount
        ).quantize(
            BillingService.MONEY_PLACES,
            rounding=ROUND_HALF_UP,
        )

        if total <= 0:
            raise ValueError(
                "Invoice total must be positive"
            )

        if total > BillingService.MAX_INVOICE_AMOUNT:
            raise ValueError(
                "Invoice total exceeds the allowed limit"
            )

        description = data.get("description")

        if description is not None:
            description = str(description).strip() or None

            if description and len(description) > 1000:
                raise ValueError(
                    "Invoice description is too long"
                )

        due_at = BillingService._validate_due_date(
            data.get("due_at")
        )

        now = BillingService._now()
        client = BillingService._client()

        invoice_payload = {
            "hospital_id": hospital_id,
            "patient_id": patient["id"],
            "invoice_number": BillingService._invoice_number(),
            "invoice_status": "draft",
            "currency": "KES",
            "subtotal": float(subtotal),
            "tax_amount": float(tax_amount),
            "total_amount": float(total),
            "amount_paid": 0,
            "balance_due": float(total),
            "description": description,
            "due_at": due_at,
            "created_by": user_id,
        }

        response = (
            client
            .table("invoices")
            .insert(invoice_payload)
            .execute()
        )

        invoice = BillingService._single(
            response
        )

        if not invoice:
            raise RuntimeError(
                "Unable to create invoice"
            )

        invoice_id = invoice["id"]

        try:
            item_payloads = [
                {
                    **item,
                    "hospital_id": hospital_id,
                    "invoice_id": invoice_id,
                }
                for item in items
            ]

            (
                client
                .table("invoice_items")
                .insert(item_payloads)
                .execute()
            )

            saved_items = BillingService._items(
                hospital_id,
                invoice_id,
            )

            if len(saved_items) != len(items):
                raise RuntimeError(
                    "Invoice items could not be verified"
                )

            issued_response = (
                client
                .table("invoices")
                .update({
                    "invoice_status": "issued",
                    "issued_at": now,
                    "updated_at": now,
                })
                .eq("id", invoice_id)
                .eq("hospital_id", hospital_id)
                .eq("invoice_status", "draft")
                .execute()
            )

            saved_invoice = BillingService._single(
                issued_response
            )

            if not saved_invoice:
                raise RuntimeError(
                    "Unable to issue invoice"
                )

        except Exception:
            # Roll back only an incomplete draft.
            # Never delete an issued invoice through this path.
            try:
                (
                    client
                    .table("invoice_items")
                    .delete()
                    .eq("invoice_id", invoice_id)
                    .eq("hospital_id", hospital_id)
                    .execute()
                )

                (
                    client
                    .table("invoices")
                    .delete()
                    .eq("id", invoice_id)
                    .eq("hospital_id", hospital_id)
                    .eq("invoice_status", "draft")
                    .execute()
                )

            except Exception:
                pass

            raise

        return BillingService.get_invoice(
            hospital_id,
            invoice_id,
        )

    @staticmethod
    def list_invoices(
        hospital_id,
        patient_id=None,
        invoice_status=None,
        limit=100,
    ):
        if not hospital_id:
            raise ValueError(
                "Hospital identification is required"
            )

        limit = BillingService._limit(
            limit
        )

        if invoice_status:
            invoice_status = str(
                invoice_status
            ).strip().lower()

            if invoice_status not in BillingService.VALID_INVOICE_STATUSES:
                raise ValueError(
                    "Invalid invoice status"
                )

        query = (
            BillingService._client()
            .table("invoices")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if patient_id:
            patient_id = BillingService._uuid(
                patient_id,
                "patient_id",
            )

            query = query.eq(
                "patient_id",
                patient_id,
            )

        if invoice_status:
            query = query.eq(
                "invoice_status",
                invoice_status,
            )

        return query.execute().data or []

    @staticmethod
    def get_patient_invoices(
        hospital_id,
        user_id,
        limit=100,
    ):
        if not hospital_id:
            raise ValueError(
                "Hospital identification is required"
            )

        if not user_id:
            raise ValueError(
                "Patient profile identification is required"
            )

        limit = BillingService._limit(
            limit
        )

        patient_response = (
            BillingService._client()
            .table("patients")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", user_id)
            .eq("patient_status", "active")
            .limit(1)
            .execute()
        )

        patient = BillingService._single(
            patient_response
        )

        if not patient:
            return []

        return BillingService.list_invoices(
            hospital_id,
            patient_id=patient["id"],
            limit=limit,
        )

    @staticmethod
    def get_invoice(hospital_id, invoice_id):
        invoice = BillingService._invoice(
            hospital_id,
            invoice_id,
        )

        patient_response = (
            BillingService._client()
            .table("patients")
            .select(
                "id, profile_id, patient_number"
            )
            .eq("id", invoice["patient_id"])
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice["patients"] = BillingService._single(
            patient_response
        )

        invoice["items"] = BillingService._items(
            hospital_id,
            invoice_id,
        )

        # Payment history is read-only here.
        # This method must never settle a payment or alter
        # amount_paid, balance_due, or invoice_status.
        payment_response = (
            BillingService._client()
            .table("payments")
            .select(
                "id, amount, payment_method, payment_status, paid_at, created_at"
            )
            .eq("hospital_id", hospital_id)
            .eq("invoice_id", invoice_id)
            .order("created_at", desc=True)
            .execute()
        )

        invoice["payments"] = (
            payment_response.data or []
        )

        return invoice

    @staticmethod
    def outstanding_balances(
        hospital_id,
        patient_id=None,
    ):
        if not hospital_id:
            raise ValueError(
                "Hospital identification is required"
            )

        query = (
            BillingService._client()
            .table("invoices")
            .select(
                "id, invoice_number, patient_id, total_amount, amount_paid, balance_due, invoice_status, due_at"
            )
            .eq("hospital_id", hospital_id)
            .in_(
                "invoice_status",
                sorted(BillingService.OPEN_INVOICE_STATUSES),
            )
        )

        if patient_id:
            patient_id = BillingService._uuid(
                patient_id,
                "patient_id",
            )

            query = query.eq(
                "patient_id",
                patient_id,
            )

        invoices = (
            query
            .order("created_at", desc=True)
            .execute()
            .data or []
        )

        total_outstanding = Decimal("0.00")

        for invoice in invoices:
            balance = BillingService._decimal(
                invoice.get("balance_due", 0),
                "invoice balance",
            )

            if balance < 0:
                raise RuntimeError(
                    "An invoice has an invalid negative balance"
                )

            total_outstanding += balance

        total_outstanding = total_outstanding.quantize(
            BillingService.MONEY_PLACES,
            rounding=ROUND_HALF_UP,
        )

        return {
            "count": len(invoices),
            "total_outstanding": float(
                total_outstanding
            ),
            "currency": "KES",
            "invoices": invoices,
        }

    @staticmethod
    def cancel_invoice(hospital_id, invoice_id):
        invoice = BillingService._invoice(
            hospital_id,
            invoice_id,
        )

        if invoice.get("invoice_status") != "issued":
            raise ValueError(
                "Only unpaid issued invoices can be cancelled"
            )

        amount_paid = BillingService._money(
            invoice.get("amount_paid", 0)
        )

        total_amount = BillingService._money(
            invoice.get("total_amount", 0)
        )

        balance_due = BillingService._money(
            invoice.get("balance_due", 0)
        )

        if amount_paid != Decimal("0.00"):
            raise ValueError(
                "An invoice with payments cannot be cancelled"
            )

        if balance_due != total_amount:
            raise ValueError(
                "Invoice balance does not match its unpaid total"
            )

        response = (
            BillingService._client()
            .table("invoices")
            .update({
                "invoice_status": "cancelled",
                "updated_at": BillingService._now(),
            })
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .eq("invoice_status", "issued")
            .eq("amount_paid", 0)
            .eq("balance_due", float(total_amount))
            .execute()
        )

        cancelled = BillingService._single(
            response
        )

        if not cancelled:
            raise ValueError(
                "Unable to cancel invoice. Its status or payment balance may have changed."
            )

        return BillingService.get_invoice(
            hospital_id,
            invoice_id,
        )
