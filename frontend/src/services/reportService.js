
import { apiRequest } from "./api.js";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"
).replace(/\/+$/, "");

export const reportService = {
  async getHospitalOverview(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/hospital-overview${query ? `?${query}` : ""}`
    );
  },

  async getHospitalPerformance(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/hospital-performance${query ? `?${query}` : ""}`
    );
  },

  async getHospitalStatistics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/hospital-statistics${query ? `?${query}` : ""}`
    );
  },

  async getDepartmentPerformance(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/department-performance${query ? `?${query}` : ""}`
    );
  },

  async getPatientReport(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/patients/${patientId}${query ? `?${query}` : ""}`
    );
  },

  async getMyPatientReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/patients/me${query ? `?${query}` : ""}`
    );
  },

  async getPatientClinicalSummary(patientId) {
    return apiRequest(
      `/api/reports/patients/${patientId}/clinical-summary`
    );
  },

  async getPatientHealthTimeline(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/patients/${patientId}/health-timeline${query ? `?${query}` : ""}`
    );
  },

  async getPatientVisitHistory(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/patients/${patientId}/visit-history${query ? `?${query}` : ""}`
    );
  },

  async getAppointmentReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/appointments${query ? `?${query}` : ""}`
    );
  },

  async getQueueReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/queues${query ? `?${query}` : ""}`
    );
  },

  async getDoctorPerformance(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/doctor-performance${query ? `?${query}` : ""}`
    );
  },

  async getNursingReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/nursing${query ? `?${query}` : ""}`
    );
  },

  async getLaboratoryReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/laboratory${query ? `?${query}` : ""}`
    );
  },

  async getPharmacyReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/pharmacy${query ? `?${query}` : ""}`
    );
  },

  async getPharmacyInventoryReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/pharmacy/inventory${query ? `?${query}` : ""}`
    );
  },

  async getLowStockReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/pharmacy/low-stock${query ? `?${query}` : ""}`
    );
  },

  async getExpiringMedicationReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/pharmacy/expiring${query ? `?${query}` : ""}`
    );
  },

  async getFinancialReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/financial${query ? `?${query}` : ""}`
    );
  },

  async getRevenueReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/financial/revenue${query ? `?${query}` : ""}`
    );
  },

  async getOutstandingPaymentsReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/financial/outstanding${query ? `?${query}` : ""}`
    );
  },

  async getPaymentMethodReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/financial/payment-methods${query ? `?${query}` : ""}`
    );
  },

  async getInsuranceClaimsReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/insurance-claims${query ? `?${query}` : ""}`
    );
  },

  async getStaffActivityReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/staff-activity${query ? `?${query}` : ""}`
    );
  },

  async getPatientFeedbackReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/patient-feedback${query ? `?${query}` : ""}`
    );
  },

  async getSystemAuditReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/audit-logs${query ? `?${query}` : ""}`
    );
  },

  async generateReport(reportData) {
    return apiRequest("/api/reports/generate", {
      method: "POST",
      body: reportData
    });
  },

  async getReportHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/reports/history${query ? `?${query}` : ""}`
    );
  },

  async getReport(reportId) {
    return apiRequest(`/api/reports/${reportId}`);
  },

  async deleteReport(reportId) {
    return apiRequest(`/api/reports/${reportId}`, {
      method: "DELETE"
    });
  },

  async downloadReport(reportId, format = "pdf") {
    const token = localStorage.getItem("afya_access_token");

    const response = await fetch(
      `${API_BASE_URL}/api/reports/${reportId}/download?format=${encodeURIComponent(format)}`,
      {
        method: "GET",
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {}
      }
    );

    if (!response.ok) {
      let message = "Unable to download the report.";

      try {
        const data = await response.json();
        message = data.message || data.error || message;
      } catch {
        message = "Unable to download the report.";
      }

      throw new Error(message);
    }

    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = `afya-smart-report-${reportId}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(downloadUrl);

    return true;
  },

  async exportReport(reportData) {
    return apiRequest("/api/reports/export", {
      method: "POST",
      body: reportData
    });
  },

  async getAnalyticsDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/analytics/dashboard${query ? `?${query}` : ""}`
    );
  },

  async getPatientAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/analytics/patients${query ? `?${query}` : ""}`
    );
  },

  async getAppointmentAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/analytics/appointments${query ? `?${query}` : ""}`
    );
  },

  async getFinancialAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/analytics/financial${query ? `?${query}` : ""}`
    );
  },

  async getPharmacyAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/analytics/pharmacy${query ? `?${query}` : ""}`
    );
  },

  async getDepartmentAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/analytics/departments${query ? `?${query}` : ""}`
    )
  }
};
