
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const aiService = {
  async getAssistantStatus() {
    return apiRequest("/api/ai/status");
  },

  async sendAssistantMessage(data) {
    return apiRequest("/api/ai/assistant/messages", {
      method: "POST",
      body: data
    });
  },

  async getAssistantHistory(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/ai/assistant/history${query ? `?${query}` : ""}`);
  },

  async clearAssistantHistory() {
    return apiRequest("/api/ai/assistant/history", {
      method: "DELETE"
    });
  },

  async generateClinicalSummary(patientId, data) {
    return apiRequest(`/api/ai/patients/${id(patientId)}/clinical-summary`, {
      method: "POST",
      body: data
    });
  },

  async summariseMedicalRecord(recordId, data = {}) {
    return apiRequest(`/api/ai/medical-records/${id(recordId)}/summary`, {
      method: "POST",
      body: data
    });
  },

  async highlightLaboratoryResults(resultId, data = {}) {
    return apiRequest(`/api/ai/laboratory-results/${id(resultId)}/highlights`, {
      method: "POST",
      body: data
    });
  },

  async checkMedicationInteractions(data) {
    return apiRequest("/api/ai/medication-interactions", {
      method: "POST",
      body: data
    });
  },

  async generatePatientEducation(data) {
    return apiRequest("/api/ai/patient-education", {
      method: "POST",
      body: data
    });
  },

  async suggestFollowUp(patientId, data = {}) {
    return apiRequest(`/api/ai/patients/${id(patientId)}/follow-up-suggestions`, {
      method: "POST",
      body: data
    });
  },

  async forecastPharmacyStock(pharmacyId, data = {}) {
    return apiRequest(`/api/ai/pharmacies/${id(pharmacyId)}/stock-forecast`, {
      method: "POST",
      body: data
    });
  },

  async forecastHospitalInventory(hospitalId, data = {}) {
    return apiRequest(`/api/ai/hospitals/${id(hospitalId)}/inventory-forecast`, {
      method: "POST",
      body: data
    });
  },

  async analyseAppointmentTrends(hospitalId, data = {}) {
    return apiRequest(`/api/ai/hospitals/${id(hospitalId)}/appointment-analysis`, {
      method: "POST",
      body: data
    });
  },

  async generateAdministrativeSummary(hospitalId, data) {
    return apiRequest(`/api/ai/hospitals/${id(hospitalId)}/administrative-summary`, {
      method: "POST",
      body: data
    });
  },

  async getAIRecommendations(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/ai/recommendations${query ? `?${query}` : ""}`);
  },

  async reviewAIOutput(outputId, data) {
    return apiRequest(`/api/ai/outputs/${id(outputId)}/review`, {
      method: "POST",
      body: data
    });
  },

  async provideFeedback(outputId, data) {
    return apiRequest(`/api/ai/outputs/${id(outputId)}/feedback`, {
      method: "POST",
      body: data
    });
  },

  async getAIUsage(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/ai/usage${query ? `?${query}` : ""}`);
  }
};
