
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access referral services.");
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

export const referralService = {
  async getReferrals(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/referrals${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getReferral(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async createReferral(referralData) {
    const data = requireObject(referralData, "Referral information");

    if (!data.patient_id) {
      throw new Error("Patient ID is required.");
    }

    if (!data.reason?.trim()) {
      throw new Error("A referral reason is required.");
    }

    if (!data.destination_type) {
      throw new Error("A referral destination type is required.");
    }

    if (!data.destination_id) {
      throw new Error("A referral destination is required.");
    }

    return apiRequest("/api/referrals", {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async updateReferral(referralId, referralData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(referralData, "Referral information");

    return apiRequest(`/api/referrals/${id}`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async cancelReferral(referralId, reason) {
    const id = requireId(referralId, "Referral ID");

    if (!reason?.trim()) {
      throw new Error("A cancellation reason is required.");
    }

    return apiRequest(`/api/referrals/${id}/cancel`, {
      method: "POST",
      body: { reason: reason.trim() },
      token: getToken()
    });
  },

  async getPatientReferrals(patientId, filters = {}) {
    const patient = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${patient}/referrals${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getOutgoingReferrals(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${hospital}/referrals/outgoing${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getIncomingReferrals(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${hospital}/referrals/incoming${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDepartmentReferrals(departmentId, filters = {}) {
    const department = requireId(departmentId, "Department ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/departments/${department}/referrals${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getSpecialistReferrals(specialistId, filters = {}) {
    const specialist = requireId(specialistId, "Specialist ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/specialists/${specialist}/referrals${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async acceptReferral(referralId, responseData = {}) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(responseData, "Referral response");

    return apiRequest(`/api/referrals/${id}/accept`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async rejectReferral(referralId, reason) {
    const id = requireId(referralId, "Referral ID");

    if (!reason?.trim()) {
      throw new Error("A rejection reason is required.");
    }

    return apiRequest(`/api/referrals/${id}/reject`, {
      method: "POST",
      body: { reason: reason.trim() },
      token: getToken()
    });
  },

  async requestReferralInformation(referralId, requestData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(requestData, "Information request");

    if (!data.message?.trim()) {
      throw new Error("An information request message is required.");
    }

    return apiRequest(`/api/referrals/${id}/request-information`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async submitReferralInformation(referralId, informationData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(informationData, "Referral information");

    return apiRequest(`/api/referrals/${id}/submit-information`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getReferralStatus(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}/status`, {
      method: "GET",
      token: getToken()
    });
  },

  async updateReferralStatus(referralId, statusData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(statusData, "Referral status");

    if (!data.status) {
      throw new Error("A referral status is required.");
    }

    return apiRequest(`/api/referrals/${id}/status`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async getReferralHistory(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}/history`, {
      method: "GET",
      token: getToken()
    });
  },

  async getReferralConsent(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}/consent`, {
      method: "GET",
      token: getToken()
    });
  },

  async requestPatientConsent(referralId, consentData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(consentData, "Consent request");

    if (!data.consent_scope) {
      throw new Error("The requested consent scope is required.");
    }

    return apiRequest(`/api/referrals/${id}/consent/request`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async recordPatientConsent(referralId, consentData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(consentData, "Patient consent");

    if (data.consent_given !== true) {
      throw new Error("Patient consent must be explicitly confirmed.");
    }

    if (!data.consent_scope) {
      throw new Error("The consent scope is required.");
    }

    return apiRequest(`/api/referrals/${id}/consent`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async withdrawPatientConsent(referralId, withdrawalData = {}) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(withdrawalData, "Consent withdrawal information");

    return apiRequest(`/api/referrals/${id}/consent/withdraw`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getReferralDocuments(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}/documents`, {
      method: "GET",
      token: getToken()
    });
  },

  async uploadReferralDocument(referralId, file, documentType) {
    const id = requireId(referralId, "Referral ID");

    if (!(file instanceof File)) {
      throw new Error("A valid document file is required.");
    }

    if (!documentType?.trim()) {
      throw new Error("A document type is required.");
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("document_type", documentType);

    return apiRequest(`/api/referrals/${id}/documents`, {
      method: "POST",
      body: formData,
      token: getToken()
    });
  },

  async deleteReferralDocument(referralId, documentId) {
    const referral = requireId(referralId, "Referral ID");
    const document = requireId(documentId, "Document ID");

    return apiRequest(
      `/api/referrals/${referral}/documents/${document}`,
      {
        method: "DELETE",
        token: getToken()
      }
    );
  },

  async getReferralAppointments(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}/appointments`, {
      method: "GET",
      token: getToken()
    });
  },

  async scheduleReferralAppointment(referralId, appointmentData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(appointmentData, "Appointment information");

    if (!data.appointment_date) {
      throw new Error("An appointment date is required.");
    }

    return apiRequest(`/api/referrals/${id}/appointments`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getReferralOutcome(referralId) {
    const id = requireId(referralId, "Referral ID");

    return apiRequest(`/api/referrals/${id}/outcome`, {
      method: "GET",
      token: getToken()
    });
  },

  async recordReferralOutcome(referralId, outcomeData) {
    const id = requireId(referralId, "Referral ID");
    const data = requireObject(outcomeData, "Referral outcome");

    if (!data.summary?.trim()) {
      throw new Error("A referral outcome summary is required.");
    }

    return apiRequest(`/api/referrals/${id}/outcome`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getReferralDashboard(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${hospital}/referrals/dashboard${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  }
};
