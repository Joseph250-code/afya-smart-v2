from flask import (
    Blueprint,
    jsonify,
    request,
    g,
    current_app
)

from ..services.pharmacy_service import PharmacyService
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required


pharmacy_bp = Blueprint(
    "pharmacy",
    __name__,
    url_prefix="/api/pharmacy"
)


def success(
    data,
    message="Request completed successfully",
    status=200
):
    return jsonify({
        "success": True,
        "message": message,
        "data": data
    }), status


def failure(message, status=400):
    return jsonify({
        "success": False,
        "message": str(message)
    }), status


def current_hospital():
    return g.current_hospital_id


def current_user():
    return g.current_user_id


@pharmacy_bp.get("/medicines")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def list_medicines():
    try:
        medicines = PharmacyService.list_medicines(
            current_hospital(),
            search=request.args.get("search"),
            active_only=request.args.get(
                "active_only",
                "true"
            ).lower() == "true"
        )

        return success(medicines)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy medicines"
        )
        return failure(
            "Unable to retrieve medicines",
            500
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
            request.get_json(silent=True) or {}
        )

        return success(
            medicine,
            "Medicine created",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create pharmacy medicine"
        )
        return failure(
            "Unable to create medicine",
            500
        )


@pharmacy_bp.get("/medicines/<medicine_id>")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def get_medicine(medicine_id):
    try:
        medicine = PharmacyService.get_medicine(
            current_hospital(),
            medicine_id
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
            500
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
            request.get_json(silent=True) or {}
        )

        return success(
            medicine,
            "Medicine updated"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to update pharmacy medicine"
        )
        return failure(
            "Unable to update medicine",
            500
        )


@pharmacy_bp.get("/suppliers")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def list_suppliers():
    try:
        suppliers = PharmacyService.list_suppliers(
            current_hospital(),
            active_only=request.args.get(
                "active_only",
                "true"
            ).lower() == "true"
        )

        return success(suppliers)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy suppliers"
        )
        return failure(
            "Unable to retrieve suppliers",
            500
        )


@pharmacy_bp.post("/suppliers")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def create_supplier():
    try:
        supplier = PharmacyService.create_supplier(
            current_hospital(),
            request.get_json(silent=True) or {}
        )

        return success(
            supplier,
            "Supplier created",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to create pharmacy supplier"
        )
        return failure(
            "Unable to create supplier",
            500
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
            request.get_json(silent=True) or {}
        )

        return success(
            supplier,
            "Supplier updated"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to update pharmacy supplier"
        )
        return failure(
            "Unable to update supplier",
            500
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
            request.get_json(silent=True) or {}
        )

        return success(
            result,
            "Stock received",
            201
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to receive pharmacy stock"
        )
        return failure(
            "Unable to receive stock",
            500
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
            request.get_json(silent=True) or {}
        )

        return success(
            result,
            "Stock adjusted"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to adjust pharmacy stock"
        )
        return failure(
            "Unable to adjust stock",
            500
        )


@pharmacy_bp.get("/stock")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def stock_levels():
    try:
        rows = PharmacyService.get_stock_levels(
            current_hospital(),
            low_stock_only=request.args.get(
                "low_stock",
                "false"
            ).lower() == "true"
        )

        return success(rows)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy stock levels"
        )
        return failure(
            "Unable to retrieve stock levels",
            500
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
            include_expired=request.args.get(
                "include_expired",
                "false"
            ).lower() == "true"
        )

        return success(rows)

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy stock batches"
        )
        return failure(
            "Unable to retrieve stock batches",
            500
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
            limit=request.args.get("limit", 100)
        )

        return success(rows)

    except (ValueError, TypeError):
        return failure(
            "Invalid movement limit"
        )

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy stock movements"
        )
        return failure(
            "Unable to retrieve stock movements",
            500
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
            500
        )


@pharmacy_bp.get("/alerts/expiring")
@authentication_required
@hospital_access_required
@permission_required("pharmacy.manage")
def expiry_alerts():
    try:
        rows = PharmacyService.get_expiry_alerts(
            current_hospital(),
            days=request.args.get("days", 30)
        )

        return success(rows)

    except (ValueError, TypeError):
        return failure(
            "Invalid expiry alert period"
        )

    except Exception:
        current_app.logger.exception(
            "Unable to retrieve pharmacy expiry alerts"
        )
        return failure(
            "Unable to retrieve expiry alerts",
            500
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
            500
        )


@pharmacy_bp.post("/prescriptions/dispense")
@authentication_required
@hospital_access_required
@permission_required("prescriptions.dispense")
def dispense_prescription():
    try:
        result = PharmacyService.dispense(
            current_hospital(),
            current_user(),
            request.get_json(silent=True) or {}
        )

        return success(
            result,
            "Prescription item dispensed"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to dispense prescription"
        )
        return failure(
            "Unable to dispense prescription",
            500
        )


@pharmacy_bp.patch(
    "/prescriptions/items/<prescription_item_id>/medicine"
)
@authentication_required
@hospital_access_required
@permission_required("prescriptions.create")
def link_prescription_medicine(prescription_item_id):
    try:
        data = request.get_json(silent=True) or {}

        result = PharmacyService.link_prescription_item(
            current_hospital(),
            prescription_item_id,
            data.get("medicine_id")
        )

        return success(
            result,
            "Medicine linked to prescription item"
        )

    except ValueError as error:
        return failure(error)

    except Exception:
        current_app.logger.exception(
            "Unable to link prescription medicine"
        )
        return failure(
            "Unable to link prescription medicine",
            500
        )
