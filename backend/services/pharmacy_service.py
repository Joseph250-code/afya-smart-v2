
from decimal import Decimal, InvalidOperation

from ..extensions import get_supabase_admin


class PharmacyService:

    @staticmethod
    def _client():
        return get_supabase_admin()

    @staticmethod
    def _number(value, field_name, allow_zero=True):
        try:
            number = Decimal(str(value))
        except (InvalidOperation, TypeError, ValueError):
            raise ValueError(f"{field_name} must be a valid number")

        if not number.is_finite():
            raise ValueError(f"{field_name} must be a finite number")

        if number < 0 or (not allow_zero and number == 0):
            raise ValueError(f"{field_name} has an invalid value")

        return float(number)

    @staticmethod
    def _required(data, field):
        value = data.get(field)

        if value is None or str(value).strip() == "":
            raise ValueError(f"{field} is required")

        return value

    @staticmethod
    def _single(response):
        if not response.data:
            return None
        return response.data[0] if isinstance(response.data, list) else response.data

    @staticmethod
    def _validate_medicine(hospital_id, medicine_id):
        response = (
            PharmacyService._client()
            .table("pharmacy_medicines")
            .select("id, hospital_id, is_active")
            .eq("id", medicine_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        medicine = PharmacyService._single(response)

        if not medicine:
            raise ValueError("Medicine was not found in this hospital")

        if not medicine.get("is_active"):
            raise ValueError("This medicine is inactive")

        return medicine

    @staticmethod
    def create_medicine(hospital_id, user_id, data):
        medicine_code = str(
            PharmacyService._required(data, "medicine_code")
        ).strip()

        medicine_name = str(
            PharmacyService._required(data, "medicine_name")
        ).strip()

        reorder_level = PharmacyService._number(
            data.get("reorder_level", 0),
            "reorder_level"
        )

        payload = {
            "hospital_id": hospital_id,
            "medicine_code": medicine_code,
            "medicine_name": medicine_name,
            "generic_name": data.get("generic_name"),
            "brand_name": data.get("brand_name"),
            "strength": data.get("strength"),
            "dosage_form": data.get("dosage_form"),
            "route": data.get("route", "oral"),
            "unit_of_measure": data.get("unit_of_measure", "unit"),
            "reorder_level": reorder_level,
            "description": data.get("description"),
            "is_active": True,
            "created_by": user_id
        }

        response = (
            PharmacyService._client()
            .table("pharmacy_medicines")
            .insert(payload)
            .execute()
        )

        return PharmacyService._single(response)

    @staticmethod
    def get_medicine(hospital_id, medicine_id):
        response = (
            PharmacyService._client()
            .table("pharmacy_medicines")
            .select("*")
            .eq("id", medicine_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        medicine = PharmacyService._single(response)

        if not medicine:
            raise ValueError("Medicine not found")

        return medicine

    @staticmethod
    def list_medicines(hospital_id, search=None, active_only=True):
        query = (
            PharmacyService._client()
            .table("pharmacy_medicines")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("medicine_name")
        )

        if active_only:
            query = query.eq("is_active", True)

        if search:
            search_value = str(search).strip().replace("%", "")
            query = query.ilike("medicine_name", f"%{search_value}%")

        return query.execute().data or []

    @staticmethod
    def update_medicine(hospital_id, medicine_id, data):
        allowed_fields = {
            "medicine_code",
            "medicine_name",
            "generic_name",
            "brand_name",
            "strength",
            "dosage_form",
            "route",
            "unit_of_measure",
            "reorder_level",
            "description",
            "is_active"
        }

        payload = {
            key: value
            for key, value in data.items()
            if key in allowed_fields
        }

        if "reorder_level" in payload:
            payload["reorder_level"] = PharmacyService._number(
                payload["reorder_level"],
                "reorder_level"
            )

        if not payload:
            raise ValueError("No valid medicine fields were supplied")

        response = (
            PharmacyService._client()
            .table("pharmacy_medicines")
            .update(payload)
            .eq("id", medicine_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        medicine = PharmacyService._single(response)

        if not medicine:
            raise ValueError("Medicine not found")

        return medicine

    @staticmethod
    def create_supplier(hospital_id, data):
        supplier_name = str(
            PharmacyService._required(data, "supplier_name")
        ).strip()

        payload = {
            "hospital_id": hospital_id,
            "supplier_name": supplier_name,
            "contact_person": data.get("contact_person"),
            "phone": data.get("phone"),
            "email": data.get("email"),
            "address": data.get("address"),
            "tax_registration_number": data.get(
                "tax_registration_number"
            ),
            "is_active": True
        }

        response = (
            PharmacyService._client()
            .table("pharmacy_suppliers")
            .insert(payload)
            .execute()
        )

        return PharmacyService._single(response)

    @staticmethod
    def list_suppliers(hospital_id, active_only=True):
        query = (
            PharmacyService._client()
            .table("pharmacy_suppliers")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("supplier_name")
        )

        if active_only:
            query = query.eq("is_active", True)

        return query.execute().data or []

    @staticmethod
    def update_supplier(hospital_id, supplier_id, data):
        allowed_fields = {
            "supplier_name",
            "contact_person",
            "phone",
            "email",
            "address",
            "tax_registration_number",
            "is_active"
        }

        payload = {
            key: value
            for key, value in data.items()
            if key in allowed_fields
        }

        if not payload:
            raise ValueError("No valid supplier fields were supplied")

        response = (
            PharmacyService._client()
            .table("pharmacy_suppliers")
            .update(payload)
            .eq("id", supplier_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        supplier = PharmacyService._single(response)

        if not supplier:
            raise ValueError("Supplier not found")

        return supplier

    @staticmethod
    def receive_stock(
        hospital_id,
        user_id,
        data
    ):
        medicine_id = PharmacyService._required(
            data,
            "medicine_id"
        )

        PharmacyService._validate_medicine(
            hospital_id,
            medicine_id
        )

        quantity = PharmacyService._number(
            data.get("quantity"),
            "quantity",
            allow_zero=False
        )

        unit_cost = PharmacyService._number(
            data.get("unit_cost"),
            "unit_cost"
        )

        selling_price = PharmacyService._number(
            data.get("selling_price"),
            "selling_price"
        )

        supplier_id = data.get("supplier_id")

        if supplier_id:
            response = (
                PharmacyService._client()
                .table("pharmacy_suppliers")
                .select("id")
                .eq("id", supplier_id)
                .eq("hospital_id", hospital_id)
                .eq("is_active", True)
                .limit(1)
                .execute()
            )

            if not PharmacyService._single(response):
                raise ValueError(
                    "Supplier not found or inactive in this hospital"
                )

        result = PharmacyService._client().rpc(
            "receive_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_medicine_id": medicine_id,
                "p_supplier_id": supplier_id,
                "p_batch_number": PharmacyService._required(
                    data,
                    "batch_number"
                ),
                "p_quantity": quantity,
                "p_unit_cost": unit_cost,
                "p_selling_price": selling_price,
                "p_expiry_date": data.get("expiry_date"),
                "p_received_by": user_id,
                "p_notes": data.get("notes")
            }
        ).execute()

        return result.data

    @staticmethod
    def adjust_stock(hospital_id, user_id, data):
        quantity = PharmacyService._number(
            data.get("quantity"),
            "quantity",
            allow_zero=False
        )

        direction = data.get("direction")

        if direction not in {"in", "out"}:
            raise ValueError("Direction must be in or out")

        result = PharmacyService._client().rpc(
            "adjust_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_batch_id": PharmacyService._required(
                    data,
                    "batch_id"
                ),
                "p_quantity": quantity,
                "p_direction": direction,
                "p_reason": PharmacyService._required(
                    data,
                    "reason"
                ),
                "p_performed_by": user_id
            }
        ).execute()

        return result.data

    @staticmethod
    def dispense(hospital_id, user_id, data):
        quantity = PharmacyService._number(
            data.get("quantity"),
            "quantity",
            allow_zero=False
        )

        result = PharmacyService._client().rpc(
            "dispense_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_batch_id": PharmacyService._required(
                    data,
                    "batch_id"
                ),
                "p_prescription_item_id": PharmacyService._required(
                    data,
                    "prescription_item_id"
                ),
                "p_quantity": quantity,
                "p_performed_by": user_id,
                "p_notes": data.get("notes")
            }
        ).execute()

        return result.data

    @staticmethod
    def get_stock_levels(hospital_id, low_stock_only=False):
        response = (
            PharmacyService._client()
            .table("pharmacy_medicine_stock")
            .select("*")
            .eq("hospital_id", hospital_id)
            .eq("is_active", True)
            .order("medicine_name")
            .execute()
        )

        rows = response.data or []

        if low_stock_only:
            rows = [
                row for row in rows
                if float(row.get("available_stock") or 0)
                <= float(row.get("reorder_level") or 0)
            ]

        return rows

    @staticmethod
    def get_stock_batches(
        hospital_id,
        medicine_id=None,
        include_expired=False
    ):
        query = (
            PharmacyService._client()
            .table("pharmacy_stock_batches")
            .select(
                "*, pharmacy_medicines(medicine_name, medicine_code, strength)"
            )
            .eq("hospital_id", hospital_id)
            .order("expiry_date")
        )

        if medicine_id:
            query = query.eq("medicine_id", medicine_id)

        response = query.execute()
        batches = response.data or []

        if not include_expired:
            from datetime import date

            batches = [
                batch for batch in batches
                if not batch.get("expiry_date")
                or batch["expiry_date"] >= date.today().isoformat()
            ]

        return batches

    @staticmethod
    def get_stock_movements(
        hospital_id,
        medicine_id=None,
        limit=100
    ):
        limit = max(1, min(int(limit), 500))

        query = (
            PharmacyService._client()
            .table("pharmacy_stock_movements")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if medicine_id:
            query = query.eq("medicine_id", medicine_id)

        return query.execute().data or []

    @staticmethod
    def get_low_stock_alerts(hospital_id):
        return PharmacyService.get_stock_levels(
            hospital_id,
            low_stock_only=True
        )

    @staticmethod
    def get_expiry_alerts(hospital_id, days=30):
        from datetime import date, timedelta

        days = max(1, min(int(days), 365))
        cutoff = (date.today() + timedelta(days=days)).isoformat()

        response = (
            PharmacyService._client()
            .table("pharmacy_stock_batches")
            .select(
                "*, pharmacy_medicines(medicine_name, medicine_code, strength)"
            )
            .eq("hospital_id", hospital_id)
            .gt("quantity_available", 0)
            .lte("expiry_date", cutoff)
            .gte("expiry_date", date.today().isoformat())
            .order("expiry_date")
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_expired_stock(hospital_id):
        from datetime import date

        response = (
            PharmacyService._client()
            .table("pharmacy_stock_batches")
            .select(
                "*, pharmacy_medicines(medicine_name, medicine_code, strength)"
            )
            .eq("hospital_id", hospital_id)
            .gt("quantity_available", 0)
            .lt("expiry_date", date.today().isoformat())
            .order("expiry_date")
            .execute()
        )

        return response.data or []

    @staticmethod
    def link_prescription_item(
        hospital_id,
        prescription_item_id,
        medicine_id
    ):
        PharmacyService._validate_medicine(
            hospital_id,
            medicine_id
        )

        response = (
            PharmacyService._client()
            .table("prescription_items")
            .select(
                "id, prescription_id, prescriptions!inner(hospital_id, status)"
            )
            .eq("id", prescription_item_id)
            .eq("prescriptions.hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        item = PharmacyService._single(response)

        if not item:
            raise ValueError(
                "Prescription item not found in this hospital"
            )

        prescription = item.get("prescriptions") or {}

        if prescription.get("status") != "draft":
            raise ValueError(
                "Medicine can only be linked while the prescription is a draft"
            )

        updated = (
            PharmacyService._client()
            .table("prescription_items")
            .update({"medicine_id": medicine_id})
            .eq("id", prescription_item_id)
            .execute()
        )

        return PharmacyService._single(updated)
