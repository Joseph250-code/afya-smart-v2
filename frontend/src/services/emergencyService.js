
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access emergency services.");
  }

  return token;
};

const requireId = (value, fieldName) => {
  if (!value) {
    throw new Error(`${fieldName} is required.`);
  }

  return encodeURIComponent(value);
};

const requireObject = (value, fieldName) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${fieldName} must contain valid information.`);
  }

  return value;
};

const buildQuery = (filters = {}) => {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      params.set(key, String(value));
    }
  });

  return params.toString();
};

export const emergencyService = {
  async createEmergencyAlert(alertData) {
    const data = requireObject(alertData, "Emergency alert");

    if (!data.description?.trim()) {
      throw new Error("An emergency description is required.");
    }

    if (!data.emergency_type) {
      throw new Error("An emergency type is required.");
    }

    return apiRequest("/api/emergencies/alerts", {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getEmergencyAlerts(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/emergencies/alerts${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getEmergencyAlert(alertId) {
    const id = requireId(alertId, "Emergency alert ID");

    return apiRequest(`/api/emergencies/alerts/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async updateEmergencyAlert(alertId, alertData) {
    const id = requireId(alertId, "Emergency alert ID");
    const data = requireObject(alertData, "Emergency alert information");

    return apiRequest(`/api/emergencies/alerts/${id}`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async acknowledgeEmergencyAlert(alertId, responseData = {}) {
    const id = requireId(alertId, "Emergency alert ID");
    const data = requireObject(responseData, "Acknowledgement information");

    return apiRequest(`/api/emergencies/alerts/${id}/acknowledge`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async closeEmergencyAlert(alertId, closureData) {
    const id = requireId(alertId, "Emergency alert ID");
    const data = requireObject(closureData, "Emergency closure information");

    if (!data.resolution?.trim()) {
      throw new Error("A resolution summary is required.");
    }

    return apiRequest(`/api/emergencies/alerts/${id}/close`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async createTriageAssessment(patientId, triageData) {
    const patient = requireId(patientId, "Patient ID");
    const data = requireObject(triageData, "Triage assessment");

    if (!data.chief_complaint?.trim()) {
      throw new Error("The patient's chief complaint is required.");
    }

    if (!data.triage_category) {
      throw new Error("A triage category is required.");
    }

    return apiRequest(`/api/emergencies/patients/${patient}/triage`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getTriageAssessment(triageId) {
    const id = requireId(triageId, "Triage assessment ID");

    return apiRequest(`/api/emergencies/triage/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getTriageAssessments(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/emergencies/triage${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateTriageAssessment(triageId, triageData) {
    const id = requireId(triageId, "Triage assessment ID");
    const data = requireObject(triageData, "Triage assessment");

    return apiRequest(`/api/emergencies/triage/${id}`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async reassessPatient(triageId, reassessmentData) {
    const id = requireId(triageId, "Triage assessment ID");
    const data = requireObject(reassessmentData, "Reassessment");

    if (!data.clinical_observations) {
      throw new Error("Clinical observations are required.");
    }

    return apiRequest(`/api/emergencies/triage/${id}/reassess`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getTriageQueue(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${hospital}/emergencies/triage-queue${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async requestAmbulance(ambulanceData) {
    const data = requireObject(ambulanceData, "Ambulance request");

    if (!data.patient_id) {
      throw new Error("Patient ID is required.");
    }

    if (!data.pickup_location) {
      throw new Error("Pickup location is required.");
    }

    if (!data.emergency_level) {
      throw new Error("Emergency level is required.");
    }

    return apiRequest("/api/emergencies/ambulances/request", {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getAmbulanceRequests(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/emergencies/ambulances/requests${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getAmbulanceRequest(requestId) {
    const id = requireId(requestId, "Ambulance request ID");

    return apiRequest(`/api/emergencies/ambulances/requests/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async updateAmbulanceRequest(requestId, requestData) {
    const id = requireId(requestId, "Ambulance request ID");
    const data = requireObject(requestData, "Ambulance request information");

    return apiRequest(`/api/emergencies/ambulances/requests/${id}`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async assignAmbulance(requestId, assignmentData) {
    const id = requireId(requestId, "Ambulance request ID");
    const data = requireObject(assignmentData, "Ambulance assignment");

    if (!data.ambulance_id) {
      throw new Error("Ambulance ID is required.");
    }

    return apiRequest(`/api/emergencies/ambulances/requests/${id}/assign`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async updateAmbulanceLocation(requestId, locationData) {
    const id = requireId(requestId, "Ambulance request ID");
    const data = requireObject(locationData, "Ambulance location");

    if (
      typeof data.latitude !== "number" ||
      typeof data.longitude !== "number"
    ) {
      throw new Error("Valid ambulance coordinates are required.");
    }

    return apiRequest(`/api/emergencies/ambulances/requests/${id}/location`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async updateAmbulanceStatus(requestId, statusData) {
    const id = requireId(requestId, "Ambulance request ID");
    const data = requireObject(statusData, "Ambulance status");

    if (!data.status) {
      throw new Error("An ambulance status is required.");
    }

    return apiRequest(`/api/emergencies/ambulances/requests/${id}/status`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async getAmbulanceFleet(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${hospital}/ambulances${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getPatientEmergencyContacts(patientId) {
    const patient = requireId(patientId, "Patient ID");

    return apiRequest(`/api/patients/${patient}/emergency-contacts`, {
      method: "GET",
      token: getToken()
    });
  },

  async updatePatientEmergencyContacts(patientId, contacts) {
    const patient = requireId(patientId, "Patient ID");

    if (!Array.isArray(contacts) || contacts.length !== 3) {
      throw new Error("Exactly three emergency contacts must be provided.");
    }

    return apiRequest(`/api/patients/${patient}/emergency-contacts`, {
      method: "PUT",
      body: { contacts },
      token: getToken()
    });
  },

  async notifyEmergencyContacts(patientId, notificationData) {
    const patient = requireId(patientId, "Patient ID");
    const data = requireObject(notificationData, "Emergency contact notification");

    if (!data.emergency_id) {
      throw new Error("Emergency incident ID is required.");
    }

    if (!Array.isArray(data.contact_ids) || data.contact_ids.length === 0) {
      throw new Error("At least one emergency contact must be selected.");
    }

    return apiRequest(
      `/api/patients/${patient}/emergency-contacts/notify`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getEmergencyContactNotifications(patientId, filters = {}) {
    const patient = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${patient}/emergency-contacts/notifications${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async requestEmergencyRecordAccess(patientId, accessData) {
    const patient = requireId(patientId, "Patient ID");
    const data = requireObject(accessData, "Emergency access request");

    if (!data.reason?.trim()) {
      throw new Error("An emergency access reason is required.");
    }

    if (!Array.isArray(data.requested_sections) || data.requested_sections.length === 0) {
      throw new Error("Select the medical record sections required.");
    }

    return apiRequest(
      `/api/emergencies/patients/${patient}/record-access`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getEmergencyRecordAccess(accessId) {
    const id = requireId(accessId, "Emergency access ID");

    return apiRequest(`/api/emergencies/record-access/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async approveEmergencyRecordAccess(accessId, approvalData) {
    const id = requireId(accessId, "Emergency access ID");
    const data = requireObject(approvalData, "Access approval");

    if (data.approved !== true) {
      throw new Error("Access approval must be explicitly confirmed.");
    }

    return apiRequest(`/api/emergencies/record-access/${id}/approve`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async activateBreakGlassAccess(patientId, emergencyData) {
    const patient = requireId(patientId, "Patient ID");
    const data = requireObject(emergencyData, "Emergency access justification");

    if (!data.reason?.trim()) {
      throw new Error("A clinical justification is required.");
    }

    if (!data.emergency_reference?.trim()) {
      throw new Error("An emergency reference is required.");
    }

    if (!Array.isArray(data.requested_sections) || data.requested_sections.length === 0) {
      throw new Error("Specify which medical record sections are required.");
    }

    return apiRequest(
      `/api/emergencies/patients/${patient}/break-glass-access`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getEmergencyAccessHistory(patientId, filters = {}) {
    const patient = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/emergencies/patients/${patient}/access-history${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async revokeEmergencyRecordAccess(accessId, revocationData = {}) {
    const id = requireId(accessId, "Emergency access ID");
    const data = requireObject(revocationData, "Access revocation information");

    return apiRequest(`/api/emergencies/record-access/${id}/revoke`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getEmergencyDashboard(hospitalId) {
    const hospital = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${hospital}/emergencies/dashboard`, {
      method: "GET",
      token: getToken()
    });
  },

  async getEmergencyHistory(patientId, filters = {}) {
    const patient = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${patient}/emergencies${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  }
};
