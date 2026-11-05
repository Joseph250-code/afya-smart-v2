

from datetime import date, datetime, timezone

from ..extensions import get_supabase_admin


class PharmacyService:

    @staticmethod
    def list_medicines(hospital_id, search=None, active_only=True):
        query = (
            get_supabase_admin()
            .table("pharmacy_medicines")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("generic_name")
        )

        if active_only:
            query = query.eq("is_active", True)

        if search:
            query = query.ilike("generic_name", f"%{search}%")

        response = query.execute()

        return response.data or []

    @staticmethod
    def create_medicine(
        hospital_id,
        medicine_code,
        generic_name,
        dosage_form,
        created_by,
        brand_name=None,
        strength=None,
        unit_of_measure="unit",
        reorder_level=10,
        description=None
    ):
        required = {
            "medicine_code": medicine_code,
            "generic_name": generic_name,
            "dosage_form": dosage_form
        }

        if any(
            not isinstance(value, str) or not value.strip()
            for value in required.values()
        ):
            raise ValueError(
                "Medicine code, generic name and dosage form are required"
            )

        try:
            reorder_level = float(reorder_level)
        except (TypeError, ValueError):
            raise ValueError("Reorder level must be numeric")

        if reorder_level < 0:
            raise ValueError("Reorder level cannot be negative")

        if not unit_of_measure or not str(unit_of_measure).strip():
            raise ValueError("Unit of measure is required")

        response = (
            get_supabase_admin()
            .table("pharmacy_medicines")
            .insert({
                "hospital_id": hospital_id,
                "medicine_code": medicine_code.strip(),
                "generic_name": generic_name.strip(),
                "brand_name": brand_name,
                "strength": strength,
                "dosage_form": dosage_form.strip(),
                "unit_of_measure": str(unit_of_measure).strip(),
                "reorder_level": reorder_level,
                "description": description,
                "created_by": created_by
            })
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def update_medicine(medicine_id, hospital_id, updates):
        allowed_fields = {
            "generic_name",
            "brand_name",
            "strength",
            "dosage_form",
            "unit_of_measure",
            "reorder_level",
            "description",
            "is_active"
        }

        if not updates:
            raise ValueError("No medicine changes were provided")

        invalid_fields = set(updates) - allowed_fields

        if invalid_fields:
            raise ValueError(
                "Unsupported medicine fields: "
                + ", ".join(sorted(invalid_fields))
            )

        if "reorder_level" in updates:
            try:
                updates["reorder_level"] = float(
                    updates["reorder_level"]
                )
            except (TypeError, ValueError):
                raise ValueError("Reorder level must be numeric")

            if updates["reorder_level"] < 0:
                raise ValueError("Reorder level cannot be negative")

        updates["updated_at"] = datetime.now(
            timezone.utc
        ).isoformat()

        response = (
            get_supabase_admin()
            .table("pharmacy_medicines")
            .update(updates)
            .eq("id", medicine_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def list_suppliers(hospital_id, active_only=True):
        query = (
            get_supabase_admin()
            .table("pharmacy_suppliers")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("supplier_name")
        )

        if active_only:
            query = query.eq("is_active", True)

        response = query.execute()

        return response.data or []

    @staticmethod
    def create_supplier(
        hospital_id,
        supplier_name,
        contact_person=None,
        phone=None,
        email=None,
        address=None,
        tax_registration_number=None
    ):
        if not supplier_name or not supplier_name.strip():
            raise ValueError("Supplier name is required")

        response = (
            get_supabase_admin()
            .table("pharmacy_suppliers")
            .insert({
                "hospital_id": hospital_id,
                "supplier_name": supplier_name.strip(),
                "contact_person": contact_person,
                "phone": phone,
                "email": email,
                "address": address,
                "tax_registration_number": tax_registration_number
            })
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def update_supplier(supplier_id, hospital_id, updates):
        allowed_fields = {
            "supplier_name",
            "contact_person",
            "phone",
            "email",
            "address",
            "tax_registration_number",
            "is_active"
        }

        if not updates:
            raise ValueError("No supplier changes were provided")

        invalid_fields = set(updates) - allowed_fields

        if invalid_fields:
            raise ValueError(
                "Unsupported supplier fields: "
                + ", ".join(sorted(invalid_fields))
            )

        if "supplier_name" in updates:
            if not updates["supplier_name"] or not updates["supplier_name"].strip():
                raise ValueError("Supplier name cannot be empty")

        updates["updated_at"] = datetime.now(
            timezone.utc
        ).isoformat()

        response = (
            get_supabase_admin()
            .table("pharmacy_suppliers")
            .update(updates)
            .eq("id", supplier_id)
            .eq("hospital_id", hospital_id)
            .execute()
        )

        return response.data[0] if response.data else None

    @staticmethod
    def receive_stock(
        hospital_id,
        medicine_id,
        supplier_id,
        batch_number,
        quantity,
        unit_cost,
        expiry_date,
        received_by
    ):
        if not batch_number or not str(batch_number).strip():
            raise ValueError("Batch number is required")

        try:
            quantity = float(quantity)
            unit_cost = float(unit_cost)
        except (TypeError, ValueError):
            raise ValueError("Quantity and unit cost must be numeric")

        if quantity <= 0:
            raise ValueError("Quantity must be greater than zero")

        if unit_cost < 0:
            raise ValueError("Unit cost cannot be negative")

        if expiry_date:
            try:
                expiry_date = date.fromisoformat(
                    str(expiry_date)
                ).isoformat()
            except ValueError:
                raise ValueError("Expiry date must use YYYY-MM-DD")

            if date.fromisoformat(expiry_date) < date.today():
                raise ValueError("Cannot receive an expired batch")

        response = get_supabase_admin().rpc(
            "receive_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_medicine_id": medicine_id,
                "p_supplier_id": supplier_id,
                "p_batch_number": batch_number.strip(),
                "p_quantity": quantity,
                "p_unit_cost": unit_cost,
                "p_expiry_date": expiry_date,
                "p_received_by": received_by
            }
        ).execute()

        return response.data

    @staticmethod
    def list_batches(
        hospital_id,
        medicine_id=None,
        include_empty=False
    ):
        query = (
            get_supabase_admin()
            .table("pharmacy_stock_batches")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("expiry_date")
        )

        if medicine_id:
            query = query.eq("medicine_id", medicine_id)

        if not include_empty:
            query = query.gt("quantity_available", 0)

        response = query.execute()

        return response.data or []

    @staticmethod
    def list_movements(
        hospital_id,
        medicine_id=None,
        limit=100,
        offset=0
    ):
        query = (
            get_supabase_admin()
            .table("pharmacy_stock_movements")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if medicine_id:
            query = query.eq("medicine_id", medicine_id)

        response = query.execute()

        return response.data or []

    @staticmethod
    def get_stock_summary(hospital_id):
        medicines = PharmacyService.list_medicines(
            hospital_id,
            active_only=True
        )

        batches = PharmacyService.list_batches(
            hospital_id,
            include_empty=True
        )

        summary = []

        for medicine in medicines:
            medicine_batches = [
                batch
                for batch in batches
                if batch["medicine_id"] == medicine["id"]
            ]

            available = sum(
                float(batch["quantity_available"])
                for batch in medicine_batches
                if (
                    not batch.get("expiry_date")
                    or date.fromisoformat(batch["expiry_date"]) >= date.today()
                )
            )

            summary.append({
                "medicine_id": medicine["id"],
                "medicine_code": medicine["medicine_code"],
                "generic_name": medicine["generic_name"],
                "brand_name": medicine.get("brand_name"),
                "strength": medicine.get("strength"),
                "dosage_form": medicine["dosage_form"],
                "unit_of_measure": medicine["unit_of_measure"],
                "available_quantity": available,
                "reorder_level": float(medicine["reorder_level"]),
                "low_stock": available <= float(medicine["reorder_level"])
            })

        return summary

    @staticmethod
    def get_low_stock(hospital_id):
        summary = PharmacyService.get_stock_summary(hospital_id)

        return [
            item
            for item in summary
            if item["low_stock"]
        ]

    @staticmethod
    def get_expiring_stock(hospital_id, days=90):
        try:
            days = int(days)
        except (TypeError, ValueError):
            raise ValueError("Days must be a whole number")

        if days < 1 or days > 365:
            raise ValueError("Days must be between 1 and 365")

        today = date.today()
        cutoff = date.fromordinal(today.toordinal() + days)

        batches = PharmacyService.list_batches(
            hospital_id,
            include_empty=False
        )

        return [
            batch
            for batch in batches
            if (
                batch.get("expiry_date")
                and today <= date.fromisoformat(batch["expiry_date"]) <= cutoff
            )
        ]

    @staticmethod
    def dispense(
        hospital_id,
        prescription_id,
        prescription_item_id,
        batch_id,
        quantity,
        dispensed_by,
        notes=None
    ):
        try:
            quantity = float(quantity)
        except (TypeError, ValueError):
            raise ValueError("Dispensing quantity must be numeric")

        if quantity <= 0:
            raise ValueError("Dispensing quantity must be greater than zero")

        response = get_supabase_admin().rpc(
            "dispense_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_prescription_id": prescription_id,
                "p_prescription_item_id": prescription_item_id,
                "p_batch_id": batch_id,
                "p_quantity": quantity,
                "p_dispensed_by": dispensed_by,
                "p_notes": notes
            }
        ).execute()

        return response.data

    @staticmethod
    def list_dispenses(
        hospital_id,
        prescription_id=None,
        patient_id=None,
        limit=100,
        offset=0
    ):
        query = (
            get_supabase_admin()
            .table("pharmacy_dispenses")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("dispensed_at", desc=True)
            .range(offset, offset + limit - 1)
        )

        if prescription_id:
            query = query.eq("prescription_id", prescription_id)

        if patient_id:
            query = query.eq("patient_id", patient_id)

        response = query.execute()

        return response.data or []
