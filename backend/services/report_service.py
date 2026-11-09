from decimal import Decimal
from ..extensions import get_supabase_admin


class ReportService:
    """Hospital-scoped operational summaries; no cross-hospital aggregation."""

    @staticmethod
    def _client():
        return get_supabase_admin()

    @staticmethod
    def _count(table, hospital_id, column="id", value=None):
        query = (ReportService._client().table(table)
                 .select("id", count="exact").eq("hospital_id", hospital_id))
        if column and value is not None:
            query = query.eq(column, value)
        result = query.execute()
        return result.count if result.count is not None else len(result.data or [])

    @staticmethod
    def hospital_overview(hospital_id):
        return {
            "patients": ReportService._count("patients", hospital_id, "patient_status", "active"),
            "appointments": ReportService._count("appointments", hospital_id),
            "pending_appointments": ReportService._count("appointments", hospital_id, "status", "pending"),
            "confirmed_appointments": ReportService._count("appointments", hospital_id, "status", "confirmed"),
            "laboratory_requests": ReportService._count("laboratory_requests", hospital_id),
            "pending_laboratory_requests": ReportService._count("laboratory_requests", hospital_id, "request_status", "pending"),
            "prescriptions": ReportService._count("prescriptions", hospital_id),
            "issued_prescriptions": ReportService._count("prescriptions", hospital_id, "prescription_status", "issued"),
            "invoices": ReportService._count("invoices", hospital_id),
        }

    @staticmethod
    def appointments(hospital_id, status=None, limit=100):
        query = (ReportService._client().table("appointments")
                 .select("id,appointment_number,patient_id,doctor_membership_id,appointment_date,start_time,end_time,appointment_type,status,payment_status,created_at")
                 .eq("hospital_id", hospital_id).order("appointment_date", desc=True).limit(limit))
        if status:
            query = query.eq("status", status)
        return query.execute().data or []

    @staticmethod
    def laboratory(hospital_id, status=None, limit=100):
        query = (ReportService._client().table("laboratory_requests")
                 .select("id,patient_id,appointment_id,test_name,test_category,priority,request_status,requested_by,created_at,updated_at")
                 .eq("hospital_id", hospital_id).order("created_at", desc=True).limit(limit))
        if status:
            query = query.eq("request_status", status)
        return query.execute().data or []

    @staticmethod
    def pharmacy_stock(hospital_id, low_stock_only=False, limit=200):
        query = (ReportService._client().table("pharmacy_medicine_stock")
                 .select("medicine_id,hospital_id,medicine_code,medicine_name,generic_name,brand_name,strength,dosage_form,reorder_level,available_stock,expired_stock,is_active")
                 .eq("hospital_id", hospital_id).limit(limit))
        rows = query.execute().data or []
        if low_stock_only:
            rows = [row for row in rows if float(row.get("available_stock") or 0) <= float(row.get("reorder_level") or 0)]
        return rows

    @staticmethod
    def financial(hospital_id):
        rows = (ReportService._client().table("invoices")
                .select("invoice_status,total_amount,amount_paid,balance_due")
                .eq("hospital_id", hospital_id).execute().data or [])
        total_invoiced = sum((Decimal(str(row.get("total_amount") or 0)) for row in rows), Decimal("0"))
        total_paid = sum((Decimal(str(row.get("amount_paid") or 0)) for row in rows), Decimal("0"))
        total_outstanding = sum((Decimal(str(row.get("balance_due") or 0)) for row in rows if row.get("invoice_status") in {"issued", "partially_paid", "overdue"}), Decimal("0"))
        return {
            "invoice_count": len(rows),
            "total_invoiced": float(total_invoiced),
            "total_paid": float(total_paid),
            "total_outstanding": float(total_outstanding),
            "currency": "KES",
            "status_breakdown": {
                status: sum(1 for row in rows if row.get("invoice_status") == status)
                for status in sorted({row.get("invoice_status") for row in rows if row.get("invoice_status")})
            }
        }

    @staticmethod
    def outstanding_invoices(hospital_id, limit=100):
        return (ReportService._client().table("invoices")
                .select("id,patient_id,invoice_number,invoice_status,total_amount,amount_paid,balance_due,due_at,created_at")
                .eq("hospital_id", hospital_id)
                .in_("invoice_status", ["issued", "partially_paid", "overdue"])
                .order("created_at", desc=True).limit(limit).execute().data or [])
