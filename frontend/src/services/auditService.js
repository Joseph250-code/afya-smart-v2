
import { apiRequest } from "./api.js";

export const auditService = {
  async getAuditLogs(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/logs${query ? `?${query}` : ""}`
    );
  },

  async getAuditLog(logId) {
    return apiRequest(`/api/audit/logs/${logId}`);
  },

  async getMyActivity(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/my-activity${query ? `?${query}` : ""}`
    );
  },

  async getHospitalAuditLogs(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/hospitals/${hospitalId}/logs${query ? `?${query}` : ""}`
    );
  },

  async getStaffActivity(staffId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/staff/${staffId}/activity${query ? `?${query}` : ""}`
    );
  },

  async getPatientAccessHistory(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/patients/${patientId}/access-history${query ? `?${query}` : ""}`
    );
  },

  async getMedicalRecordAccessHistory(recordId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/medical-records/${recordId}/access-history${query ? `?${query}` : ""}`
    );
  },

  async getSecurityEvents(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/security-events${query ? `?${query}` : ""}`
    );
  },

  async getSecurityEvent(eventId) {
    return apiRequest(`/api/audit/security-events/${eventId}`);
  },

  async acknowledgeSecurityEvent(eventId, acknowledgementData) {
    return apiRequest(
      `/api/audit/security-events/${eventId}/acknowledge`,
      {
        method: "POST",
        body: acknowledgementData
      }
    );
  },

  async resolveSecurityEvent(eventId, resolutionData) {
    return apiRequest(
      `/api/audit/security-events/${eventId}/resolve`,
      {
        method: "POST",
        body: resolutionData
      }
    );
  },

  async getLoginEvents(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/login-events${query ? `?${query}` : ""}`
    );
  },

  async getFailedLoginAttempts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/failed-logins${query ? `?${query}` : ""}`
    );
  },

  async getPermissionChanges(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/permission-changes${query ? `?${query}` : ""}`
    );
  },

  async getRoleChangeHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/role-changes${query ? `?${query}` : ""}`
    );
  },

  async getAdministrativeActions(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/administrative-actions${query ? `?${query}` : ""}`
    );
  },

  async getPaymentAuditHistory(paymentId) {
    return apiRequest(
      `/api/audit/payments/${paymentId}`
    );
  },

  async getPrescriptionAuditHistory(prescriptionId) {
    return apiRequest(
      `/api/audit/prescriptions/${prescriptionId}`
    );
  },

  async getAppointmentAuditHistory(appointmentId) {
    return apiRequest(
      `/api/audit/appointments/${appointmentId}`
    );
  },

  async getDataExportHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/data-exports${query ? `?${query}` : ""}`
    );
  },

  async getConsentAuditHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/consents${query ? `?${query}` : ""}`
    );
  },

  async getEmergencyAccessHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/emergency-access${query ? `?${query}` : ""}`
    );
  },

  async getAuditDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/dashboard${query ? `?${query}` : ""}`
    );
  },

  async getComplianceReport(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/audit/compliance-report${query ? `?${query}` : ""}`
    );
  },

  async exportAuditLogs(exportData) {
    return apiRequest("/api/audit/export", {
      method: "POST",
      body: exportData
    });
  }
};
