from flask import Blueprint, g, jsonify, request, current_app
from ..middleware.authentication import authentication_required
from ..middleware.hospital_access import hospital_access_required
from ..middleware.permissions import permission_required
from ..services.report_service import ReportService

report_bp = Blueprint("reports", __name__)


def _response(data):
    return jsonify({"success": True, "data": data}), 200


def _limit(default=100, maximum=500):
    try:
        value = int(request.args.get("limit", default))
    except (TypeError, ValueError):
        raise ValueError("Limit must be a valid integer.")
    if value < 1 or value > maximum:
        raise ValueError(f"Limit must be between 1 and {maximum}.")
    return value


def _error(message="Unable to generate report.", status=500):
    return jsonify({"success": False, "message": message}), status


@report_bp.get("/hospital-overview")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def hospital_overview():
    try:
        return _response(ReportService.hospital_overview(g.current_hospital_id))
    except Exception:
        current_app.logger.exception("Hospital overview report failed")
        return _error()


@report_bp.get("/hospital-statistics")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def hospital_statistics():
    try:
        return _response(ReportService.hospital_overview(g.current_hospital_id))
    except Exception:
        current_app.logger.exception("Hospital statistics report failed")
        return _error()


@report_bp.get("/hospital-performance")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def hospital_performance():
    try:
        return _response(ReportService.hospital_overview(g.current_hospital_id))
    except Exception:
        current_app.logger.exception("Hospital performance report failed")
        return _error()


@report_bp.get("/appointments")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def appointments_report():
    try:
        return _response(ReportService.appointments(g.current_hospital_id, request.args.get("status"), _limit()))
    except ValueError as exc:
        return _error(str(exc), 400)
    except Exception:
        current_app.logger.exception("Appointment report failed")
        return _error()


@report_bp.get("/laboratory")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def laboratory_report():
    try:
        return _response(ReportService.laboratory(g.current_hospital_id, request.args.get("status"), _limit()))
    except ValueError as exc:
        return _error(str(exc), 400)
    except Exception:
        current_app.logger.exception("Laboratory report failed")
        return _error()


@report_bp.get("/pharmacy")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def pharmacy_report():
    try:
        return _response(ReportService.pharmacy_stock(g.current_hospital_id, False, _limit(200)))
    except Exception:
        current_app.logger.exception("Pharmacy report failed")
        return _error()


@report_bp.get("/pharmacy/low-stock")
@authentication_required
@hospital_access_required
@permission_required("reports.view")
def low_stock_report():
    try:
        return _response(ReportService.pharmacy_stock(g.current_hospital_id, True, _limit(200)))
    except Exception:
        current_app.logger.exception("Low stock report failed")
        return _error()


@report_bp.get("/financial")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def financial_report():
    try:
        return _response(ReportService.financial(g.current_hospital_id))
    except Exception:
        current_app.logger.exception("Financial report failed")
        return _error()


@report_bp.get("/financial/revenue")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def revenue_report():
    try:
        data = ReportService.financial(g.current_hospital_id)
        return _response({"total_invoiced": data["total_invoiced"], "total_paid": data["total_paid"], "currency": data["currency"]})
    except Exception:
        current_app.logger.exception("Revenue report failed")
        return _error()


@report_bp.get("/financial/outstanding")
@authentication_required
@hospital_access_required
@permission_required("payments.view")
def outstanding_report():
    try:
        return _response(ReportService.outstanding_invoices(g.current_hospital_id, _limit()))
    except Exception:
        current_app.logger.exception("Outstanding report failed")
        return _error()
