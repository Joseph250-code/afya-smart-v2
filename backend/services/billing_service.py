
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from secrets import token_hex

from ..extensions import get_supabase_admin


class BillingService:

    VALID_INVOICE_STATUSES = {
        "draft",
        "issued",
        "partially_paid",
        "paid",
        "overdue",
        "cancelled"
    }

    MAX_INVOICE_AMOUNT = Decimal("10000000.00")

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
    def _now():
        return datetime.now(timezone.utc).isoformat()

    @staticmethod
    def _money(value):
        try:
            amount = Decimal(str(value)).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Invalid monetary amount")

        if not amount.is_finite() or amount < 0:
            raise ValueError("Amount cannot be negative")

        return amount

    @staticmethod
    def _limit(value):
        try:
            limit = int(value)
        except (TypeError, ValueError):
            raise ValueError("Invalid result limit")

        if limit < 1 or limit > 500:
            raise ValueError("Result limit must be between 1 and 500")

        return limit

    @staticmethod
    def _invoice_number():
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%d")
        return f"INV-{timestamp}-{token_hex(3).upper()}"

    @staticmethod
    def _patient(hospital_id, patient_id):
        response = (
            BillingService._client()
            .table("patients")
            .select("id, hospital_id, profile_id, patient_number, patient_status")
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        patient = BillingService._single(response)

        if not patient:
            raise ValueError("Patient not found in this hospital")

        if patient.get("patient_status") != "active":
            raise ValueError("Patient account is not active")

        return patient

    @staticmethod
    def _invoice(hospital_id, invoice_id):
        response = (
            BillingService._client()
            .table("invoices")
            .select("*")
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice = BillingService._single(response)

        if not invoice:
            raise ValueError("Invoice not found")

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
            raise ValueError("At least one invoice item is required")

        calculated = []
        subtotal = Decimal("0.00")

        allowed_types = {
            "appointment",
            "consultation",
            "laboratory",
            "prescription",
            "pharmacy",
            "other"
        }

        for item in items:
            if not isinstance(item, dict):
                raise ValueError("Invalid invoice item")

            description = str(
                item.get("description", "")
            ).strip()

            if not description:
                raise ValueError("Invoice item description is required")

            service_type = str(
                item.get("service_type", "other")
            ).strip().lower()

            if service_type not in allowed_types:
                raise ValueError("Invalid invoice service type")

            try:
                quantity = Decimal(
                    str(item.get("quantity", 1))
                )
            except (InvalidOperation, TypeError, ValueError):
                raise ValueError("Invalid invoice quantity")

            if not quantity.is_finite() or quantity <= 0:
                raise ValueError("Invoice quantity must be positive")

            if quantity > Decimal("100000"):
                raise ValueError("Invoice quantity exceeds the allowed limit")

            unit_price = BillingService._money(
                item.get("unit_price")
            )

            if unit_price <= 0:
                raise ValueError("Unit price must be positive")

            line_total = (
                quantity * unit_price
            ).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            subtotal += line_total

            calculated.append({
                "service_type": service_type,
                "service_reference_id": item.get(
                    "service_reference_id"
                ),
                "description": description,
                "quantity": float(quantity),
                "unit_price": float(unit_price),
                "line_total": float(line_total)
            })

        if subtotal > BillingService.MAX_INVOICE_AMOUNT:
            raise ValueError("Invoice subtotal exceeds the allowed limit")

        return calculated, subtotal

    @staticmethod
    def create_invoice(hospital_id, user_id, data):
        if not isinstance(data, dict):
            raise ValueError("Invoice data must be a valid object")

        patient_id = data.get("patient_id")

        if not patient_id:
            raise ValueError("patient_id is required")

        if not user_id:
            raise ValueError("Authenticated user is required")

        patient = BillingService._patient(
            hospital_id,
            patient_id
        )

        items, subtotal = BillingService._calculate_items(
            data.get("items")
        )

        tax_amount = BillingService._money(
            data.get("tax_amount", 0)
        )

        total = subtotal + tax_amount

        if total <= 0:
            raise ValueError("Invoice total must be positive")

        if total > BillingService.MAX_INVOICE_AMOUNT:
            raise ValueError("Invoice total exceeds the allowed limit")

        description = data.get("description")

        if description is not None:
            description = str(description).strip() or None

        due_at = data.get("due_at")

        if due_at is not None:
            due_at = str(due_at).strip() or None

        now = BillingService._now()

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
            "created_by": user_id
        }

        client = BillingService._client()

        response = (
            client
            .table("invoices")
            .insert(invoice_payload)
            .execute()
        )

        invoice = BillingService._single(response)

        if not invoice:
            raise RuntimeError("Unable to create invoice")

        invoice_id = invoice["id"]

        try:
            item_payloads = [
                {
                    **item,
                    "hospital_id": hospital_id,
                    "invoice_id": invoice_id
                }
                for item in items
            ]

            item_response = (
                client
                .table("invoice_items")
                .insert(item_payloads)
                .execute()
            )

            if not item_response.data:
                raise RuntimeError(
                    "Invoice items could not be saved"
                )

            issued = (
                client
                .table("invoices")
                .update({
                    "invoice_status": "issued",
                    "issued_at": now,
                    "updated_at": now
                })
                .eq("id", invoice_id)
                .eq("hospital_id", hospital_id)
                .eq("invoice_status", "draft")
                .execute()
            )

            saved = BillingService._single(issued)

            if not saved:
                raise RuntimeError("Unable to issue invoice")

        except Exception:
            client.table("invoice_items").delete().eq(
                "invoice_id",
                invoice_id
            ).eq(
                "hospital_id",
                hospital_id
            ).execute()

            client.table("invoices").delete().eq(
                "id",
                invoice_id
            ).eq(
                "hospital_id",
                hospital_id
            ).eq(
                "invoice_status",
                "draft"
            ).execute()

            raise

        return BillingService.get_invoice(
            hospital_id,
            invoice_id
        )

    @staticmethod
    def list_invoices(
        hospital_id,
        patient_id=None,
        invoice_status=None,
        limit=100
    ):
        limit = BillingService._limit(limit)

        if invoice_status:
            if invoice_status not in BillingService.VALID_INVOICE_STATUSES:
                raise ValueError("Invalid invoice status")

        query = (
            BillingService._client()
            .table("invoices")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if invoice_status:
            query = query.eq(
                "invoice_status",
                invoice_status
            )

        return query.execute().data or []

    @staticmethod
    def get_patient_invoices(
        hospital_id,
        user_id,
        limit=100
    ):
        limit = BillingService._limit(limit)

        patient_response = (
            BillingService._client()
            .table("patients")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", user_id)
            .limit(1)
            .execute()
        )

        patient = BillingService._single(patient_response)

        if not patient:
            return []

        return BillingService.list_invoices(
            hospital_id,
            patient_id=patient["id"],
            limit=limit
        )

    @staticmethod
    def get_invoice(hospital_id, invoice_id):
        invoice = BillingService._invoice(
            hospital_id,
            invoice_id
        )

        patient_response = (
            BillingService._client()
            .table("patients")
            .select("id, profile_id, patient_number")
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
            invoice_id
        )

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

        invoice["payments"] = payment_response.data or []

        return invoice

    @staticmethod
    def outstanding_balances(
        hospital_id,
        patient_id=None
    ):
        query = (
            BillingService._client()
            .table("invoices")
            .select(
                "id, invoice_number, patient_id, total_amount, amount_paid, balance_due, invoice_status, due_at"
            )
            .eq("hospital_id", hospital_id)
            .in_(
                "invoice_status",
                ["issued", "partially_paid", "overdue"]
            )
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        invoices = (
            query
            .order("created_at", desc=True)
            .execute()
            .data or []
        )

        total_outstanding = sum(
            (
                Decimal(str(invoice["balance_due"]))
                for invoice in invoices
            ),
            Decimal("0.00")
        )

        return {
            "count": len(invoices),
            "total_outstanding": float(total_outstanding),
            "currency": "KES",
            "invoices": invoices
        }

    @staticmethod
    def cancel_invoice(hospital_id, invoice_id):
        invoice = BillingService._invoice(
            hospital_id,
            invoice_id
        )

        if invoice.get("invoice_status") != "issued":
            raise ValueError(
                "Only unpaid issued invoices can be cancelled"
            )

        amount_paid = Decimal(
            str(invoice.get("amount_paid", 0))
        )

        if amount_paid > 0:
            raise ValueError(
                "An invoice with payments cannot be cancelled"
            )

        balance_due = Decimal(
            str(invoice.get("balance_due", 0))
        )

        if balance_due != Decimal(
            str(invoice.get("total_amount", 0))
        ):
            raise ValueError(
                "Invoice balance does not match its unpaid total"
            )

        response = (
            BillingService._client()
            .table("invoices")
            .update({
                "invoice_status": "cancelled",
                "updated_at": BillingService._now()
            })
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .eq("invoice_status", "issued")
            .eq("amount_paid", 0)
            .execute()
        )

        cancelled = BillingService._single(response)

        if not cancelled:
            raise ValueError(
                "Unable to cancel invoice. Its status or payment balance may have changed."
            )

        return BillingService.get_invoice(
            hospital_id,
            invoice_id
        )
