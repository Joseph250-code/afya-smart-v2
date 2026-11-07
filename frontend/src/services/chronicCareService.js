
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const chronicCareService = {
  async getCarePrograms(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/chronic-care/programs${query ? `?${query}` : ""}`);
  },

  async getPatientCarePlans(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/care-plans${query ? `?${query}` : ""}`);
  },

  async getCarePlan(planId) {
    return apiRequest(`/api/chronic-care/plans/${id(planId)}`);
  },

  async createCarePlan(patientId, data) {
    return apiRequest(`/api/patients/${id(patientId)}/care-plans`, {
      method: "POST",
      body: data
    });
  },

  async updateCarePlan(planId, data) {
    return apiRequest(`/api/chronic-care/plans/${id(planId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async pauseCarePlan(planId, reason) {
    return apiRequest(`/api/chronic-care/plans/${id(planId)}/pause`, {
      method: "POST",
      body: { reason }
    });
  },

  async completeCarePlan(planId, data = {}) {
    return apiRequest(`/api/chronic-care/plans/${id(planId)}/complete`, {
      method: "POST",
      body: data
    });
  },

  async getPatientConditions(patientId) {
    return apiRequest(`/api/patients/${id(patientId)}/chronic-conditions`);
  },

  async addPatientCondition(patientId, data) {
    return apiRequest(`/api/patients/${id(patientId)}/chronic-conditions`, {
      method: "POST",
      body: data
    });
  },

  async updatePatientCondition(conditionId, data) {
    return apiRequest(`/api/chronic-care/conditions/${id(conditionId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getMonitoringRecords(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/monitoring${query ? `?${query}` : ""}`);
  },

  async recordMonitoringMeasurement(patientId, data) {
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/monitoring`, {
      method: "POST",
      body: data
    });
  },

  async getBloodGlucoseHistory(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/blood-glucose${query ? `?${query}` : ""}`);
  },

  async getBloodPressureHistory(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/blood-pressure${query ? `?${query}` : ""}`);
  },

  async getWeightHistory(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/weight${query ? `?${query}` : ""}`);
  },

  async getCareGoals(planId) {
    return apiRequest(`/api/chronic-care/plans/${id(planId)}/goals`);
  },

  async createCareGoal(planId, data) {
    return apiRequest(`/api/chronic-care/plans/${id(planId)}/goals`, {
      method: "POST",
      body: data
    });
  },

  async updateCareGoal(goalId, data) {
    return apiRequest(`/api/chronic-care/goals/${id(goalId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getFollowUps(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/follow-ups${query ? `?${query}` : ""}`);
  },

  async scheduleFollowUp(patientId, data) {
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/follow-ups`, {
      method: "POST",
      body: data
    });
  },

  async updateFollowUp(followUpId, data) {
    return apiRequest(`/api/chronic-care/follow-ups/${id(followUpId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getPatientProgress(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/chronic-care/progress${query ? `?${query}` : ""}`);
  },

  async getCareAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/chronic-care/alerts${query ? `?${query}` : ""}`);
  },

  async getChronicCareDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/chronic-care/dashboard${query ? `?${query}` : ""}`);
  }
};
