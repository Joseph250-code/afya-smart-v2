
from decimal import Decimal, InvalidOperation
from datetime import date, timedelta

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
            raise ValueError(
                f"{field_name} must be a valid number"
            )

        if not number.is_finite():
            raise ValueError(
                f"{field_name} must be a finite number"
            )

        if number < 0 or (not allow_zero and number == 0):
            raise ValueError(
                f"{field_name} has an invalid value"
            )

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

        if isinstance(response.data, list):
            return response.data[0]

        return response.data

    @staticmethod
    def _get_active_membership_id(hospital_id, user_id):
        """
        Resolve the authenticated user's active membership
        within the selected hospital.

        Stock batches, stock movements and dispensing records
        reference hospital_memberships.id rather than profiles.id.
        """
        response = (
            PharmacyService._client()
            .table("hospital_memberships")
            .select("id")
            .eq("hospital_id", hospital_id)
            .eq("user_id", user_id)
            .eq("membership_status", "active")
            .limit(1)
            .execute()
        )

        membership = PharmacyService._single(response)

        if not membership:
            raise ValueError(
                "No active hospital membership found for this user"
            )

        return membership["id"]

    @staticmethod
    def _get_active_pharmacist_membership_id(
        hospital_id,
        user_id
    ):
        """
        Resolve an active membership specifically assigned
        the hospital pharmacist role.

        The database function independently validates this role
        as a second security boundary.
        """
        client = PharmacyService._client()

        memberships_response = (
            client
            .table("hospital_memberships")
            .select("id, role_id")
            .eq("hospital_id", hospital_id)
            .eq("user_id", user_id)
            .eq("membership_status", "active")
            .execute()
        )

        memberships = memberships_response.data or []

        if not memberships:
            raise ValueError(
                "No active hospital membership found for this user"
            )

        role_ids = list({
            membership["role_id"]
            for membership in memberships
            if membership.get("role_id")
        })

        if not role_ids:
            raise ValueError(
                "No role is assigned to this hospital membership"
            )

        roles_response = (
            client
            .table("roles")
            .select("id, code, role_scope")
            .in_("id", role_ids)
            .execute()
        )

        roles = {
            role["id"]: role
            for role in (roles_response.data or [])
        }

        for membership in memberships:
            role = roles.get(membership.get("role_id"))

            if (
                role
                and role.get("code") == "pharmacist"
                and role.get("role_scope") == "hospital"
            ):
                return membership["id"]

        raise ValueError(
            "An active hospital pharmacist membership is required "
            "to dispense prescriptions"
        )

    @staticmethod
    def _validate_date(value, field_name):
        if not value:
            return None

        try:
            parsed_date = date.fromisoformat(str(value))
        except (TypeError, ValueError):
            raise ValueError(
                f"{field_name} must use YYYY-MM-DD format"
            )

        return parsed_date.isoformat()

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
            raise ValueError(
                "Medicine was not found in this hospital"
            )

        if not medicine.get("is_active"):
            raise ValueError("This medicine is inactive")

        return medicine

    @staticmethod
    def _validate_batch(hospital_id, batch_id):
        response = (
            PharmacyService._client()
            .table("pharmacy_stock_batches")
            .select(
                "id, hospital_id, medicine_id, quantity_available"
            )
            .eq("id", batch_id)
            .eq("hospital_id", hospital_id)
            .limit(1)
            .execute()
        )

        batch = PharmacyService._single(response)

        if not batch:
            raise ValueError(
                "Stock batch was not found in this hospital"
            )

        return batch

    # ---------------------------------------------------------
    # MEDICINE CATALOGUE
    # ---------------------------------------------------------

    @staticmethod
    def create_medicine(hospital_id, user_id, data):
        medicine_code = str(
            PharmacyService._required(
                data,
                "medicine_code"
            )
        ).strip()

        medicine_name = str(
            PharmacyService._required(
                data,
                "medicine_name"
            )
        ).strip()

        if not medicine_code or not medicine_name:
            raise ValueError(
                "Medicine code and name cannot be empty"
            )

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
            "unit_of_measure": data.get(
                "unit_of_measure",
                "unit"
            ),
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

        medicine = PharmacyService._single(response)

        if not medicine:
            raise ValueError("Unable to create medicine")

        return medicine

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
    def list_medicines(
        hospital_id,
        search=None,
        active_only=True
    ):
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
            search_value = str(search).strip()

            if search_value:
                search_value = (
                    search_value
                    .replace("%", "")
                    .replace("*", "")
                    .replace(",", "")
                )

                query = query.ilike(
                    "medicine_name",
                    f"%{search_value}%"
                )

        return query.execute().data or []

    @staticmethod
    def update_medicine(
        hospital_id,
        medicine_id,
        data
    ):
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
            payload["reorder_level"] = (
                PharmacyService._number(
                    payload["reorder_level"],
                    "reorder_level"
                )
            )

        for field in (
            "medicine_code",
            "medicine_name"
        ):
            if field in payload:
                payload[field] = str(
                    payload[field]
                ).strip()

                if not payload[field]:
                    raise ValueError(
                        f"{field} cannot be empty"
                    )

        if not payload:
            raise ValueError(
                "No valid medicine fields were supplied"
            )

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

    # ---------------------------------------------------------
    # SUPPLIERS
    # ---------------------------------------------------------

    @staticmethod
    def create_supplier(hospital_id, data):
        supplier_name = str(
            PharmacyService._required(
                data,
                "supplier_name"
            )
        ).strip()

        if not supplier_name:
            raise ValueError("Supplier name cannot be empty")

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

        supplier = PharmacyService._single(response)

        if not supplier:
            raise ValueError("Unable to create supplier")

        return supplier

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
    def update_supplier(
        hospital_id,
        supplier_id,
        data
    ):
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

        if "supplier_name" in payload:
            payload["supplier_name"] = str(
                payload["supplier_name"]
            ).strip()

            if not payload["supplier_name"]:
                raise ValueError(
                    "supplier_name cannot be empty"
                )

        if not payload:
            raise ValueError(
                "No valid supplier fields were supplied"
            )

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

    # ---------------------------------------------------------
    # STOCK RECEIVING
    # ---------------------------------------------------------

    @staticmethod
    def receive_stock(hospital_id, user_id, data):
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

        batch_number = str(
            PharmacyService._required(
                data,
                "batch_number"
            )
        ).strip()

        if not batch_number:
            raise ValueError(
                "Batch number cannot be empty"
            )

        expiry_date = PharmacyService._validate_date(
            data.get("expiry_date"),
            "expiry_date"
        )

        if expiry_date and date.fromisoformat(
            expiry_date
        ) <= date.today():
            raise ValueError(
                "Expiry date must be in the future"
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
                    "Supplier not found or inactive "
                    "in this hospital"
                )

        membership_id = (
            PharmacyService._get_active_membership_id(
                hospital_id,
                user_id
            )
        )

        result = PharmacyService._client().rpc(
            "receive_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_medicine_id": medicine_id,
                "p_supplier_id": supplier_id,
                "p_batch_number": batch_number,
                "p_quantity": quantity,
                "p_unit_cost": unit_cost,
                "p_selling_price": selling_price,
                "p_expiry_date": expiry_date,
                "p_received_by": membership_id,
                "p_notes": data.get("notes")
            }
        ).execute()

        return result.data

    # ---------------------------------------------------------
    # STOCK ADJUSTMENTS
    # ---------------------------------------------------------

    @staticmethod
    def adjust_stock(hospital_id, user_id, data):
        batch_id = PharmacyService._required(
            data,
            "batch_id"
        )

        PharmacyService._validate_batch(
            hospital_id,
            batch_id
        )

        quantity = PharmacyService._number(
            data.get("quantity"),
            "quantity",
            allow_zero=False
        )

        direction = data.get("direction")

        if direction not in {"in", "out"}:
            raise ValueError(
                "Direction must be in or out"
            )

        reason = str(
            PharmacyService._required(
                data,
                "reason"
            )
        ).strip()

        if not reason:
            raise ValueError(
                "Adjustment reason cannot be empty"
            )

        membership_id = (
            PharmacyService._get_active_membership_id(
                hospital_id,
                user_id
            )
        )

        result = PharmacyService._client().rpc(
            "adjust_pharmacy_stock",
            {
                "p_hospital_id": hospital_id,
                "p_batch_id": batch_id,
                "p_quantity": quantity,
                "p_direction": direction,
                "p_reason": reason,
                "p_performed_by": membership_id
            }
        ).execute()

        return result.data

    # ---------------------------------------------------------
    # PRESCRIPTION DISPENSING
    # ---------------------------------------------------------

    @staticmethod
    def dispense(hospital_id, user_id, data):
        """
        Dispense an issued prescription through the atomic
        Supabase database function.

        The database function performs the authoritative checks:
        pharmacist role, appointment completion, verified
        consultation payment, finalized medical record, stock,
        medication records and pharmacy invoice creation.

        Pharmacy medicine charges remain outstanding until
        a separately verified payment is recorded.
        """
        prescription_id = PharmacyService._required(
            data,
            "prescription_id"
        )

        notes = data.get("notes")

        if notes is not None:
            notes = str(notes).strip() or None

        membership_id = (
            PharmacyService._get_active_pharmacist_membership_id(
                hospital_id,
                user_id
            )
        )

        result = PharmacyService._client().rpc(
            "dispense_prescription_atomic",
            {
                "p_hospital_id": hospital_id,
                "p_prescription_id": prescription_id,
                "p_performed_by": membership_id,
                "p_notes": notes
            }
        ).execute()

        if result.data is None:
            raise ValueError(
                "Prescription dispensing did not return a result"
            )

        return result.data

    # ---------------------------------------------------------
    # STOCK LEVELS
    # ---------------------------------------------------------

    @staticmethod
    def get_stock_levels(
        hospital_id,
        low_stock_only=False
    ):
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
                row
                for row in rows
                if float(
                    row.get("available_stock") or 0
                ) <= float(
                    row.get("reorder_level") or 0
                )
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
                "*, pharmacy_medicines("
                "medicine_name, medicine_code, strength)"
            )
            .eq("hospital_id", hospital_id)
            .order("expiry_date")
        )

        if medicine_id:
            query = query.eq(
                "medicine_id",
                medicine_id
            )

        batches = query.execute().data or []

        if not include_expired:
            today = date.today().isoformat()

            batches = [
                batch
                for batch in batches
                if not batch.get("expiry_date")
                or batch["expiry_date"] >= today
            ]

        return batches

    @staticmethod
    def get_stock_movements(
        hospital_id,
        medicine_id=None,
        limit=100
    ):
        try:
            limit = int(limit)
        except (TypeError, ValueError):
            raise ValueError(
                "Movement limit must be a valid integer"
            )

        limit = max(1, min(limit, 500))

        query = (
            PharmacyService._client()
            .table("pharmacy_stock_movements")
            .select("*")
            .eq("hospital_id", hospital_id)
            .order("created_at", desc=True)
            .limit(limit)
        )

        if medicine_id:
            query = query.eq(
                "medicine_id",
                medicine_id
            )

        return query.execute().data or []

    # ---------------------------------------------------------
    # STOCK ALERTS
    # ---------------------------------------------------------

    @staticmethod
    def get_low_stock_alerts(hospital_id):
        return PharmacyService.get_stock_levels(
            hospital_id,
            low_stock_only=True
        )

    @staticmethod
    def get_expiry_alerts(hospital_id, days=30):
        try:
            days = int(days)
        except (TypeError, ValueError):
            raise ValueError(
                "Expiry alert period must be an integer"
            )

        days = max(1, min(days, 365))

        today = date.today()

        cutoff = (
            today + timedelta(days=days)
        ).isoformat()

        response = (
            PharmacyService._client()
            .table("pharmacy_stock_batches")
            .select(
                "*, pharmacy_medicines("
                "medicine_name, medicine_code, strength)"
            )
            .eq("hospital_id", hospital_id)
            .gt("quantity_available", 0)
            .lte("expiry_date", cutoff)
            .gte("expiry_date", today.isoformat())
            .order("expiry_date")
            .execute()
        )

        return response.data or []

    @staticmethod
    def get_expired_stock(hospital_id):
        today = date.today().isoformat()

        response = (
            PharmacyService._client()
            .table("pharmacy_stock_batches")
            .select(
                "*, pharmacy_medicines("
                "medicine_name, medicine_code, strength)"
            )
            .eq("hospital_id", hospital_id)
            .gt("quantity_available", 0)
            .lt("expiry_date", today)
            .order("expiry_date")
            .execute()
        )

        return response.data or []

    # ---------------------------------------------------------
    # PRESCRIPTION MEDICINE LINKING
    # ---------------------------------------------------------

    @staticmethod
    def link_prescription_item(
        hospital_id,
        prescription_item_id,
        medicine_id
    ):
        if not medicine_id:
            raise ValueError("medicine_id is required")

        PharmacyService._validate_medicine(
            hospital_id,
            medicine_id
        )

        response = (
            PharmacyService._client()
            .table("prescription_items")
            .select(
                "id, prescription_id, "
                "prescriptions!inner("
                "hospital_id, prescription_status)"
            )
            .eq("id", prescription_item_id)
            .eq(
                "prescriptions.hospital_id",
                hospital_id
            )
            .limit(1)
            .execute()
        )

        item = PharmacyService._single(response)

        if not item:
            raise ValueError(
                "Prescription item not found in this hospital"
            )

        prescription = item.get("prescriptions") or {}

        if prescription.get("prescription_status") != "draft":
            raise ValueError(
                "Medicine can only be linked while "
                "the prescription is a draft"
            )

        updated = (
            PharmacyService._client()
            .table("prescription_items")
            .update({
                "medicine_id": medicine_id
            })
            .eq("id", prescription_item_id)
            .eq("prescription_id", item["prescription_id"])
            .execute()
        )

        result = PharmacyService._single(updated)

        if not result:
            raise ValueError(
                "Unable to link medicine to prescription item"
            )

        return result
