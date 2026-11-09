
from flask import (
    Blueprint,
    jsonify,
    request,
    g,
    current_app,
)

from ..services.pharmacy_service import PharmacyService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


pharmacy_bp = Blueprint(
    "pharmacy",
    __name__,
    url_prefix="/api/pharmacy",
)


def success(
    data,
    message="Request completed successfully",
    status=200,
):
    return jsonify({
        "success": True,
        "message": message,
        "data": data,
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "message": str(message),
    }), status


def current_hospital():
    return g.current_hospital_id


def current_user():
    user_id = getattr(g, "current_user_id", None)

    if not user_id:
        user = getattr(g, "current_user", None)

        if user:
            user_id = getattr(user, "id", None)

            if not user_id and isinstance(user, dict):
                user_id = user.get("id")

    if not user_id:
        raise ValueError(
            "Authenticated user could not be identified"
        )

    return user_id


def request_data():
    data = request.get_json(silent=True)

    if data is None:
        return {}

    if not isinstance(data, dict):
        raise ValueError(
            "Request body must be a JSON object"
        )

    return data


def query_boolean(name, default=True):
    value = request.args.get(name)

    if value is None:
        return default

    value = value.lower()

    if value not in {"true", "false"}:
        raise ValueError(
            f"{name} must be true or false"
        )

    return value == "true"


@pharmacy_bp.get("/medicines")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def list_medicines():
    try:
        medicines = PharmacyService.list_medicines(
            current_hospital(),
            search=request.args.get("search"),
            active_only=query_boolean("active_only"),
        )

        return success(medicines)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy medicines"
        )
        return failure(
            "Unable to retrieve medicines",
            500,
        )


@pharmacy_bp.post("/medicines")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def create_medicine():
    try:
        medicine = PharmacyService.create_medicine(
            current_hospital(),
            current_user(),
            request_data(),
        )

        return success(
            medicine,
            "Medicine created",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create pharmacy medicine"
        )
        return failure(
            "Unable to create medicine",
            500,
        )


@pharmacy_bp.get("/medicines/<medicine_id>")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def get_medicine(medicine_id):
    try:
        medicine = PharmacyService.get_medicine(
            current_hospital(),
            medicine_id,
        )

        return success(medicine)

    except ValueError as error:
        return failure(error, 404)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy medicine"
        )
        return failure(
            "Unable to retrieve medicine",
            500,
        )


@pharmacy_bp.patch("/medicines/<medicine_id>")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def update_medicine(medicine_id):
    try:
        medicine = PharmacyService.update_medicine(
            current_hospital(),
            medicine_id,
            request_data(),
        )

        return success(
            medicine,
            "Medicine updated",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to update pharmacy medicine"
        )
        return failure(
            "Unable to update medicine",
            500,
        )


@pharmacy_bp.get("/suppliers")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def list_suppliers():
    try:
        suppliers = PharmacyService.list_suppliers(
            current_hospital(),
            active_only=query_boolean("active_only"),
        )

        return success(suppliers)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy suppliers"
        )
        return failure(
            "Unable to retrieve suppliers",
            500,
        )


@pharmacy_bp.post("/suppliers")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def create_supplier():
    try:
        supplier = PharmacyService.create_supplier(
            current_hospital(),
            request_data(),
        )

        return success(
            supplier,
            "Supplier created",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create pharmacy supplier"
        )
        return failure(
            "Unable to create supplier",
            500,
        )


@pharmacy_bp.patch("/suppliers/<supplier_id>")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def update_supplier(supplier_id):
    try:
        supplier = PharmacyService.update_supplier(
            current_hospital(),
            supplier_id,
            request_data(),
        )

        return success(
            supplier,
            "Supplier updated",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to update pharmacy supplier"
        )
        return failure(
            "Unable to update supplier",
            500,
        )


@pharmacy_bp.post("/stock/receive")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def receive_stock():
    try:
        result = PharmacyService.receive_stock(
            current_hospital(),
            current_user(),
            request_data(),
        )

        return success(
            result,
            "Stock received",
            201,
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to receive pharmacy stock"
        )
        return failure(
            "Unable to receive stock",
            500,
        )


@pharmacy_bp.post("/stock/adjust")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def adjust_stock():
    try:
        result = PharmacyService.adjust_stock(
            current_hospital(),
            current_user(),
            request_data(),
        )

        return success(
            result,
            "Stock adjusted",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to adjust pharmacy stock"
        )
        return failure(
            "Unable to adjust stock",
            500,
        )


@pharmacy_bp.get("/stock")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def stock_levels():
    try:
        rows = PharmacyService.get_stock_levels(
            current_hospital(),
            low_stock_only=query_boolean(
                "low_stock",
                False,
            ),
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy stock levels"
        )
        return failure(
            "Unable to retrieve stock levels",
            500,
        )


@pharmacy_bp.get("/stock/batches")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def stock_batches():
    try:
        rows = PharmacyService.get_stock_batches(
            current_hospital(),
            medicine_id=request.args.get("medicine_id"),
            include_expired=query_boolean(
                "include_expired",
                False,
            ),
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy stock batches"
        )
        return failure(
            "Unable to retrieve stock batches",
            500,
        )


@pharmacy_bp.get("/stock/movements")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def stock_movements():
    try:
        rows = PharmacyService.get_stock_movements(
            current_hospital(),
            medicine_id=request.args.get("medicine_id"),
            limit=request.args.get("limit", 100),
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy stock movements"
        )
        return failure(
            "Unable to retrieve stock movements",
            500,
        )


@pharmacy_bp.get("/alerts/low-stock")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def low_stock_alerts():
    try:
        rows = PharmacyService.get_low_stock_alerts(
            current_hospital()
        )

        return success(rows)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve low-stock alerts"
        )
        return failure(
            "Unable to retrieve low-stock alerts",
            500,
        )


@pharmacy_bp.get("/alerts/expiring")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def expiry_alerts():
    try:
        rows = PharmacyService.get_expiry_alerts(
            current_hospital(),
            days=request.args.get("days", 30),
        )

        return success(rows)

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy expiry alerts"
        )
        return failure(
            "Unable to retrieve expiry alerts",
            500,
        )


@pharmacy_bp.get("/alerts/expired")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def expired_stock():
    try:
        rows = PharmacyService.get_expired_stock(
            current_hospital()
        )

        return success(rows)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve expired pharmacy stock"
        )
        return failure(
            "Unable to retrieve expired stock",
            500,
        )


@pharmacy_bp.post("/prescriptions/dispense")
@authentication_required
@hospital_access_required
@permission_required("prescriptions.dispense")
def dispense_prescription():
    try:
        data = request_data()

        if not data.get("prescription_id"):
            return failure(
                "prescription_id is required"
            )

        result = PharmacyService.dispense(
            current_hospital(),
            current_user(),
            data,
        )

        return success(
            result,
            "Prescription dispensed successfully",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to dispense prescription"
        )
        return failure(
            "Unable to dispense prescription",
            500,
        )


@pharmacy_bp.patch(
    "/prescriptions/items/<prescription_item_id>/medicine"
)
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def link_prescription_medicine(prescription_item_id):
    try:
        data = request_data()

        result = PharmacyService.link_prescription_item(
            current_hospital(),
            prescription_item_id,
            data.get("medicine_id"),
        )

        return success(
            result,
            "Medicine linked to prescription item",
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to link prescription medicine"
        )
        return failure(
            "Unable to link prescription medicine",
            500,
        )
