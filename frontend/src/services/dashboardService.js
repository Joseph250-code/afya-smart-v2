
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const dashboardService = {
  async getMyDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/me${query ? `?${query}` : ""}`);
  },

  async getPlatformAdminDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/platform-admin${query ? `?${query}` : ""}`);
  },

  async getHospitalAdminDashboard(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/hospitals/${id(hospitalId)}/dashboard/admin${query ? `?${query}` : ""}`);
  },

  async getPatientDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/patient${query ? `?${query}` : ""}`);
  },

  async getDoctorDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/doctor${query ? `?${query}` : ""}`);
  },

  async getNurseDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/nurse${query ? `?${query}` : ""}`);
  },

  async getPharmacistDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/pharmacist${query ? `?${query}` : ""}`);
  },

  async getLaboratoryDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/laboratory${query ? `?${query}` : ""}`);
  },

  async getReceptionistDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/receptionist${query ? `?${query}` : ""}`);
  },

  async getDepartmentDashboard(departmentId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/departments/${id(departmentId)}/dashboard${query ? `?${query}` : ""}`);
  },

  async getHospitalOverview(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/hospitals/${id(hospitalId)}/dashboard/overview${query ? `?${query}` : ""}`);
  },

  async getDashboardStatistics(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/statistics${query ? `?${query}` : ""}`);
  },

  async getDashboardActivity(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/activity${query ? `?${query}` : ""}`);
  },

  async getDashboardAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/alerts${query ? `?${query}` : ""}`);
  },

  async getDashboardTasks(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/tasks${query ? `?${query}` : ""}`);
  },

  async getDashboardTrends(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/trends${query ? `?${query}` : ""}`);
  },

  async getDashboardSummary(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/dashboard/summary${query ? `?${query}` : ""}`);
  }
};
