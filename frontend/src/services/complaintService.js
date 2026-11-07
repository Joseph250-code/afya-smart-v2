
import { apiRequest } from "./api.js";

export const complaintService = {
  async submitComplaint(complaintData) {
    return apiRequest("/api/complaints", {
      method: "POST",
      body: complaintData
    });
  },

  async getMyComplaints(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/complaints/my${query ? `?${query}` : ""}`
    );
  },

  async getComplaints(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/complaints${query ? `?${query}` : ""}`
    );
  },

  async getComplaint(complaintId) {
    return apiRequest(`/api/complaints/${complaintId}`);
  },

  async updateComplaint(complaintId, updates) {
    return apiRequest(`/api/complaints/${complaintId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async withdrawComplaint(complaintId, reason) {
    return apiRequest(`/api/complaints/${complaintId}/withdraw`, {
      method: "POST",
      body: { reason }
    });
  },

  async assignComplaint(complaintId, assignmentData) {
    return apiRequest(
      `/api/complaints/${complaintId}/assign`,
      {
        method: "POST",
        body: assignmentData
      }
    );
  },

  async reassignComplaint(complaintId, assignmentData) {
    return apiRequest(
      `/api/complaints/${complaintId}/reassign`,
      {
        method: "POST",
        body: assignmentData
      }
    );
  },

  async getComplaintAssignments(complaintId) {
    return apiRequest(
      `/api/complaints/${complaintId}/assignments`
    );
  },

  async startInvestigation(complaintId, investigationData = {}) {
    return apiRequest(
      `/api/complaints/${complaintId}/investigation/start`,
      {
        method: "POST",
        body: investigationData
      }
    );
  },

  async updateInvestigation(complaintId, investigationData) {
    return apiRequest(
      `/api/complaints/${complaintId}/investigation`,
      {
        method: "PATCH",
        body: investigationData
      }
    );
  },

  async addInvestigationFinding(complaintId, findingData) {
    return apiRequest(
      `/api/complaints/${complaintId}/investigation/findings`,
      {
        method: "POST",
        body: findingData
      }
    );
  },

  async getInvestigationHistory(complaintId) {
    return apiRequest(
      `/api/complaints/${complaintId}/investigation/history`
    );
  },

  async resolveComplaint(complaintId, resolutionData) {
    return apiRequest(
      `/api/complaints/${complaintId}/resolve`,
      {
        method: "POST",
        body: resolutionData
      }
    );
  },

  async rejectComplaint(complaintId, rejectionData) {
    return apiRequest(
      `/api/complaints/${complaintId}/reject`,
      {
        method: "POST",
        body: rejectionData
      }
    );
  },

  async reopenComplaint(complaintId, reason) {
    return apiRequest(
      `/api/complaints/${complaintId}/reopen`,
      {
        method: "POST",
        body: { reason }
      }
    );
  },

  async getComplaintHistory(complaintId) {
    return apiRequest(
      `/api/complaints/${complaintId}/history`
    );
  },

  async addComplaintComment(complaintId, commentData) {
    return apiRequest(
      `/api/complaints/${complaintId}/comments`,
      {
        method: "POST",
        body: commentData
      }
    );
  },

  async getComplaintComments(complaintId) {
    return apiRequest(
      `/api/complaints/${complaintId}/comments`
    );
  },

  async submitFeedback(feedbackData) {
    return apiRequest("/api/feedback", {
      method: "POST",
      body: feedbackData
    });
  },

  async getMyFeedback(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/feedback/my${query ? `?${query}` : ""}`
    );
  },

  async getFeedback(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/feedback${query ? `?${query}` : ""}`
    );
  },

  async getFeedbackItem(feedbackId) {
    return apiRequest(`/api/feedback/${feedbackId}`);
  },

  async respondToFeedback(feedbackId, responseData) {
    return apiRequest(
      `/api/feedback/${feedbackId}/respond`,
      {
        method: "POST",
        body: responseData
      }
    );
  },

  async submitIncidentReport(incidentData) {
    return apiRequest("/api/incidents", {
      method: "POST",
      body: incidentData
    });
  },

  async getIncidents(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/incidents${query ? `?${query}` : ""}`
    );
  },

  async getIncident(incidentId) {
    return apiRequest(`/api/incidents/${incidentId}`);
  },

  async updateIncident(incidentId, updates) {
    return apiRequest(`/api/incidents/${incidentId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async assignIncident(incidentId, assignmentData) {
    return apiRequest(
      `/api/incidents/${incidentId}/assign`,
      {
        method: "POST",
        body: assignmentData
      }
    );
  },

  async investigateIncident(incidentId, investigationData) {
    return apiRequest(
      `/api/incidents/${incidentId}/investigation`,
      {
        method: "POST",
        body: investigationData
      }
    );
  },

  async resolveIncident(incidentId, resolutionData) {
    return apiRequest(
      `/api/incidents/${incidentId}/resolve`,
      {
        method: "POST",
        body: resolutionData
      }
    );
  },

  async getIncidentHistory(incidentId) {
    return apiRequest(
      `/api/incidents/${incidentId}/history`
    );
  },

  async submitFollowUp(followUpData) {
    return apiRequest("/api/complaints/follow-ups", {
      method: "POST",
      body: followUpData
    });
  },

  async getFollowUps(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/complaints/follow-ups${query ? `?${query}` : ""}`
    );
  },

  async getComplaintDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/complaints/dashboard${query ? `?${query}` : ""}`
    );
  },

  async getComplaintAnalytics(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/complaints/analytics${query ? `?${query}` : ""}`
    );
  }
};
