
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import uuid

from ..extensions import get_supabase_admin


class BillingService:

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
            amount = Decimal(str(value)).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError("Invalid monetary amount")

        if not amount.is_finite() or amount < 0:
            raise ValueError("Amount cannot be negative")

        if amount > Decimal("10000000"):
            raise ValueError("Amount exceeds the allowed limit")

        return amount

    @staticmethod
    def _required(data, field):
        value = data.get(field)
        if value is None or str(value).strip() == "":
            raise ValueError(f"{field} is required")
        return str(value).strip()

    @staticmethod
    def _invoice_number():
        timestamp = datetime.now(timezone.utc).strftime("%Y%m%d")
        suffix = uuid.uuid4().hex[:8].upper()
        return f"INV-{timestamp}-{suffix}"

    @staticmethod
    def _patient(hospital_id, patient_id):
        response = (
            BillingService._client()
            .table("patients")
            .select("id, profile_id, patient_number, hospital_id, patient_status")
            .eq("id", patient_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        patient = BillingService._single(response)

        if not patient:
            raise ValueError("Patient not found in this hospital")

        if patient["patient_status"] != "active":
            raise ValueError("Invoices cannot be issued to inactive patients")

        return patient

    @staticmethod
    def create_invoice(hospital_id, user_id, data):
        patient_id = BillingService._required(data, "patient_id")
        patient = BillingService._patient(hospital_id, patient_id)

        items = data.get("items")

        if not isinstance(items, list) or not items:
            raise ValueError("At least one invoice item is required")

        prepared_items = []
        subtotal = Decimal("0.00")

        allowed_services = {
            "appointment",
            "consultation",
            "laboratory",
            "prescription",
            "pharmacy",
            "other"
        }

        for item in items:
            if not isinstance(item, dict):
                raise ValueError("Each invoice item must be an object")

            description = BillingService._required(
                item,
                "description"
            )

            service_type = item.get("service_type", "other")

            if service_type not in allowed_services:
                raise ValueError("Invalid invoice service type")

            try:
                quantity = Decimal(str(item.get("quantity", 1)))
            except (InvalidOperation, TypeError, ValueError):
                raise ValueError("Invalid invoice item quantity")

            if not quantity.is_finite() or quantity <= 0:
                raise ValueError("Quantity must be greater than zero")

            if quantity > 100000:
                raise ValueError("Quantity exceeds the allowed limit")

            unit_price = BillingService._money(
                item.get("unit_price")
            )

            if unit_price <= 0:
                raise ValueError("Unit price must be greater than zero")

            line_total = (quantity * unit_price).quantize(
                Decimal("0.01"),
                rounding=ROUND_HALF_UP
            )

            subtotal += line_total

            prepared_items.append({
                "service_type": service_type,
                "service_reference_id": item.get(
                    "service_reference_id"
                ),
                "description": description,
                "quantity": float(quantity),
                "unit_price": float(unit_price),
                "line_total": float(line_total)
            })

        tax_amount = BillingService._money(
            data.get("tax_amount", 0)
        )

        total_amount = (subtotal + tax_amount).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP
        )

        if total_amount <= 0:
            raise ValueError("Invoice total must be greater than zero")

        now = datetime.now(timezone.utc).isoformat()

        invoice_payload = {
            "hospital_id": hospital_id,
            "patient_id": patient_id,
            "invoice_number": BillingService._invoice_number(),
            "invoice_status": "draft",
            "currency": "KES",
            "subtotal": float(subtotal),
            "tax_amount": float(tax_amount),
            "total_amount": float(total_amount),
            "amount_paid": 0,
            "balance_due": float(total_amount),
            "description": data.get("description"),
            "issued_at": now,
            "due_at": data.get("due_at"),
            "created_by": user_id
        }

        invoice_response = (
            BillingService._client()
            .table("invoices")
            .insert(invoice_payload)
            .execute()
        )

        invoice = BillingService._single(invoice_response)

        if not invoice:
            raise ValueError("Invoice could not be created")

        rows = [
            {
                **item,
                "hospital_id": hospital_id,
                "invoice_id": invoice["id"]
            }
            for item in prepared_items
        ]

        try:
            BillingService._client().table(
                "invoice_items"
            ).insert(rows).execute()

            issued = (
                BillingService._client()
                .table("invoices")
                .update({
                    "invoice_status": "issued",
                    "updated_at": now
                })
                .eq("id", invoice["id"])
                .eq("hospital_id", hospital_id)
                .execute()
            )

            invoice = BillingService._single(issued)

        except Exception:
            BillingService._client().table(
                "invoices"
            ).update({
                "invoice_status": "cancelled",
                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()
            }).eq(
                "id",
                invoice["id"]
            ).eq(
                "hospital_id",
                hospital_id
            ).execute()
            raise

        invoice["items"] = rows
        invoice["patient"] = patient
        return invoice

    @staticmethod
    def get_invoice(hospital_id, invoice_id):
        response = (
            BillingService._client()
            .table("invoices")
            .select("*, patients(id, profile_id, patient_number)")
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        invoice = BillingService._single(response)

        if not invoice:
            raise ValueError("Invoice not found")

        items = (
            BillingService._client()
            .table("invoice_items")
            .select("*")
            .eq("invoice_id", invoice_id)
            .eq("hospital_id", hospital_id)
            .order("created_at")
            .execute()
        )

        payments = (
            BillingService._client()
            .table("payments")
            .select("id, amount, payment_method, payment_status, paid_at, created_at")
            .eq("invoice_id", invoice_id)
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .execute()
        )

        invoice["items"] = items.data or []
        invoice["payments"] = payments.data or []
        return invoice

    @staticmethod
    def list_invoices(
        hospital_id,
        patient_id=None,
        invoice_status=None,
        limit=100
    ):
        try:
            limit = max(1, min(int(limit), 500))
        except (TypeError, ValueError):
            raise ValueError("Invalid result limit")

        query = (
            BillingService._client()
            .table("invoices")
            .select("*, patients(id, profile_id, patient_number)")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        if invoice_status:
            query = query.eq("invoice_status", invoice_status)

        return query.execute().data or []

    @staticmethod
    def get_patient_invoices(hospital_id, profile_id, limit=100):
        patients = (
            BillingService._client()
            .table("patients")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("profile_id", profile_id)
            .limit(1)
            .execute()
        ).data or []

        if not patients:
            raise ValueError("Patient record not found")

        return BillingService.list_invoices(
            hospital_id,
            patient_id=patients[0]["id"],
            limit=limit
        )

    @staticmethod
    def outstanding_balances(hospital_id, patient_id=None):
        query = (
            BillingService._client()
            .table("invoices")
            .select(
                "id, invoice_number, patient_id, invoice_status, total_amount, amount_paid, balance_due, due_at, created_at"
            )
            .eq("hospital_id", hospital_id)
            .in_(
                "invoice_status",
                ["issued", "partially_paid", "overdue"]
            )
            .gt("balance_due", 0)
            .order("due_at")
        )

        if patient_id:
            query = query.eq("patient_id", patient_id)

        invoices = query.execute().data or []

        total_outstanding = sum(
            (
                Decimal(str(invoice["balance_due"]))
                for invoice in invoices
            ),
            Decimal("0.00")
        )

        return {
            "invoices": invoices,
            "invoice_count": len(invoices),
            "total_outstanding": float(total_outstanding)
        }

    @staticmethod
    def cancel_invoice(hospital_id, invoice_id):
        invoice = BillingService.get_invoice(
            hospital_id,
            invoice_id
        )

        if invoice["invoice_status"] != "issued":
            raise ValueError("Only unpaid issued invoices can be cancelled")

        if Decimal(str(invoice["amount_paid"])) > 0:
            raise ValueError("An invoice with payments cannot be cancelled")

        result = (
            BillingService._client()
            .table("invoices")
            .update({
                "invoice_status": "cancelled",
                "updated_at": datetime.now(
                    timezone.utc
                ).isoformat()
            })
            .eq("id", invoice_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return BillingService._single(result)
