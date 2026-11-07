
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const queueService = {
  async getHospitalQueues(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/hospitals/${id(hospitalId)}/queues${query ? `?${query}` : ""}`);
  },

  async getDepartmentQueue(departmentId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/departments/${id(departmentId)}/queue${query ? `?${query}` : ""}`);
  },

  async getQueue(queueId) {
    return apiRequest(`/api/queues/${id(queueId)}`);
  },

  async registerWalkIn(data) {
    return apiRequest("/api/queues/walk-ins", {
      method: "POST",
      body: data
    });
  },

  async createQueueEntry(data) {
    return apiRequest("/api/queues", {
      method: "POST",
      body: data
    });
  },

  async getQueueEntry(entryId) {
    return apiRequest(`/api/queues/entries/${id(entryId)}`);
  },

  async getPatientQueueEntries(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/patients/${id(patientId)}/queue-entries${query ? `?${query}` : ""}`);
  },

  async updateQueueEntry(entryId, data) {
    return apiRequest(`/api/queues/entries/${id(entryId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async updateTriagePriority(entryId, data) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/triage`, {
      method: "PATCH",
      body: data
    });
  },

  async callNextPatient(queueId, data = {}) {
    return apiRequest(`/api/queues/${id(queueId)}/call-next`, {
      method: "POST",
      body: data
    });
  },

  async recallPatient(entryId, data = {}) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/recall`, {
      method: "POST",
      body: data
    });
  },

  async markPatientArrived(entryId) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/arrived`, {
      method: "POST"
    });
  },

  async startConsultation(entryId, data = {}) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/start-consultation`, {
      method: "POST",
      body: data
    });
  },

  async completeQueueEntry(entryId, data = {}) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/complete`, {
      method: "POST",
      body: data
    });
  },

  async skipQueueEntry(entryId, reason) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/skip`, {
      method: "POST",
      body: { reason }
    });
  },

  async cancelQueueEntry(entryId, reason) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/cancel`, {
      method: "POST",
      body: { reason }
    });
  },

  async transferQueueEntry(entryId, data) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/transfer`, {
      method: "POST",
      body: data
    });
  },

  async getWaitingTime(queueId) {
    return apiRequest(`/api/queues/${id(queueId)}/waiting-time`);
  },

  async getQueuePosition(entryId) {
    return apiRequest(`/api/queues/entries/${id(entryId)}/position`);
  },

  async getQueueHistory(queueId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/queues/${id(queueId)}/history${query ? `?${query}` : ""}`);
  },

  async getQueueDashboard(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/hospitals/${id(hospitalId)}/queue-dashboard${query ? `?${query}` : ""}`);
  }
};
