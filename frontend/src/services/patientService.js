
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access patient information.");
  }

  return token;
};

export const patientService = {
  async getProfile() {
    return apiRequest("/api/patients/me", {
      method: "GET",
      token: getToken()
    });
  },

  async updateProfile(profileData) {
    return apiRequest("/api/patients/me", {
      method: "PUT",
      body: profileData,
      token: getToken()
    });
  },

  async getMedicalHistory() {
    return apiRequest("/api/patients/me/medical-history", {
      method: "GET",
      token: getToken()
    });
  },

  async getMedicalRecords() {
    return apiRequest("/api/patients/me/medical-records", {
      method: "GET",
      token: getToken()
    });
  },

  async getRecordById(recordId) {
    if (!recordId) {
      throw new Error("A medical record ID is required.");
    }

    return apiRequest(`/api/patients/me/medical-records/${encodeURIComponent(recordId)}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getAllergies() {
    return apiRequest("/api/patients/me/allergies", {
      method: "GET",
      token: getToken()
    });
  },

  async getMedications() {
    return apiRequest("/api/patients/me/medications", {
      method: "GET",
      token: getToken()
    });
  },

  async getEmergencyContacts() {
    return apiRequest("/api/patients/me/emergency-contacts", {
      method: "GET",
      token: getToken()
    });
  },

  async saveEmergencyContacts(contacts) {
    if (!Array.isArray(contacts) || contacts.length !== 3) {
      throw new Error("Exactly three emergency contacts are required.");
    }

    return apiRequest("/api/patients/me/emergency-contacts", {
      method: "PUT",
      body: { contacts },
      token: getToken()
    });
  },

  async getAppointments() {
    return apiRequest("/api/patients/me/appointments", {
      method: "GET",
      token: getToken()
    });
  },

  async requestAppointment(appointmentData) {
    return apiRequest("/api/appointments", {
      method: "POST",
      body: appointmentData,
      token: getToken()
    });
  },

  async cancelAppointment(appointmentId, reason = "") {
    if (!appointmentId) {
      throw new Error("An appointment ID is required.");
    }

    return apiRequest(`/api/appointments/${encodeURIComponent(appointmentId)}/cancel`, {
      method: "POST",
      body: { reason },
      token: getToken()
    });
  }
};
