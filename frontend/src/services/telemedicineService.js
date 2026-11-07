
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access telemedicine services.");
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

export const telemedicineService = {
  async getConsultations(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/consultations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getConsultation(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(`/api/telemedicine/consultations/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async bookConsultation(consultationData) {
    const data = requireObject(consultationData, "Consultation information");

    if (!data.patient_id) {
      throw new Error("Patient ID is required.");
    }

    if (!data.doctor_id) {
      throw new Error("Doctor ID is required.");
    }

    if (!data.hospital_id) {
      throw new Error("Hospital ID is required.");
    }

    if (!data.scheduled_at) {
      throw new Error("A consultation date and time are required.");
    }

    if (!data.consultation_type) {
      throw new Error("A consultation type is required.");
    }

    return apiRequest("/api/telemedicine/consultations", {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async updateConsultation(consultationId, consultationData) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(consultationData, "Consultation information");

    return apiRequest(`/api/telemedicine/consultations/${id}`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async cancelConsultation(consultationId, reason) {
    const id = requireId(consultationId, "Consultation ID");

    if (!reason?.trim()) {
      throw new Error("A cancellation reason is required.");
    }

    return apiRequest(`/api/telemedicine/consultations/${id}/cancel`, {
      method: "POST",
      body: { reason: reason.trim() },
      token: getToken()
    });
  },

  async rescheduleConsultation(consultationId, scheduleData) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(scheduleData, "Rescheduling information");

    if (!data.scheduled_at) {
      throw new Error("A new consultation date and time are required.");
    }

    return apiRequest(`/api/telemedicine/consultations/${id}/reschedule`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getMyConsultations(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/my-consultations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getPatientConsultations(patientId, filters = {}) {
    const patient = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/patients/${patient}/consultations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDoctorConsultations(doctorId, filters = {}) {
    const doctor = requireId(doctorId, "Doctor ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/doctors/${doctor}/consultations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getAvailableSlots(doctorId, filters = {}) {
    const doctor = requireId(doctorId, "Doctor ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/doctors/${doctor}/available-slots${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createVideoSession(consultationId, sessionData = {}) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(sessionData, "Video session information");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getVideoSession(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async joinVideoSession(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session/join`,
      {
        method: "POST",
        token: getToken()
      }
    );
  },

  async leaveVideoSession(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session/leave`,
      {
        method: "POST",
        token: getToken()
      }
    );
  },

  async endVideoSession(consultationId, sessionData = {}) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(sessionData, "Session information");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session/end`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getVideoSessionParticipants(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session/participants`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getVideoSessionConnection(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/video-session/connection`,
      {
        method: "POST",
        token: getToken()
      }
    );
  },

  async getMessages(conversationId, filters = {}) {
    const conversation = requireId(conversationId, "Conversation ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/conversations/${conversation}/messages${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async sendMessage(conversationId, messageData) {
    const conversation = requireId(conversationId, "Conversation ID");
    const data = requireObject(messageData, "Message");

    if (!data.message?.trim()) {
      throw new Error("A message cannot be empty.");
    }

    return apiRequest(
      `/api/telemedicine/conversations/${conversation}/messages`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getMyConversations(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/conversations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createConversation(conversationData) {
    const data = requireObject(conversationData, "Conversation information");

    if (!data.participant_id) {
      throw new Error("A conversation participant is required.");
    }

    return apiRequest("/api/telemedicine/conversations", {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async markMessageAsRead(conversationId, messageId) {
    const conversation = requireId(conversationId, "Conversation ID");
    const message = requireId(messageId, "Message ID");

    return apiRequest(
      `/api/telemedicine/conversations/${conversation}/messages/${message}/read`,
      {
        method: "PATCH",
        token: getToken()
      }
    );
  },

  async markConversationAsRead(conversationId) {
    const conversation = requireId(conversationId, "Conversation ID");

    return apiRequest(
      `/api/telemedicine/conversations/${conversation}/read`,
      {
        method: "PATCH",
        token: getToken()
      }
    );
  },

  async uploadMessageAttachment(conversationId, file, attachmentType) {
    const conversation = requireId(conversationId, "Conversation ID");

    if (!(file instanceof File)) {
      throw new Error("A valid attachment file is required.");
    }

    if (!attachmentType?.trim()) {
      throw new Error("An attachment type is required.");
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("attachment_type", attachmentType);

    return apiRequest(
      `/api/telemedicine/conversations/${conversation}/attachments`,
      {
        method: "POST",
        body: formData,
        token: getToken()
      }
    );
  },

  async getConsultationNotes(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/notes`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createConsultationNote(consultationId, noteData) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(noteData, "Consultation note");

    if (!data.note?.trim()) {
      throw new Error("A consultation note is required.");
    }

    return apiRequest(
      `/api/telemedicine/consultations/${id}/notes`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getConsultationSummary(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/summary`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async completeConsultation(consultationId, completionData) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(completionData, "Consultation completion");

    if (!data.summary?.trim()) {
      throw new Error("A consultation summary is required.");
    }

    return apiRequest(
      `/api/telemedicine/consultations/${id}/complete`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getConsultationHistory(patientId, filters = {}) {
    const patient = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/patients/${patient}/history${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDoctorConsultationHistory(doctorId, filters = {}) {
    const doctor = requireId(doctorId, "Doctor ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/telemedicine/doctors/${doctor}/history${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getConsultationFeedback(consultationId) {
    const id = requireId(consultationId, "Consultation ID");

    return apiRequest(
      `/api/telemedicine/consultations/${id}/feedback`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async submitConsultationFeedback(consultationId, feedbackData) {
    const id = requireId(consultationId, "Consultation ID");
    const data = requireObject(feedbackData, "Consultation feedback");

    if (
      typeof data.rating !== "number" ||
      data.rating < 1 ||
      data.rating > 5
    ) {
      throw new Error("A rating between 1 and 5 is required.");
    }

    return apiRequest(
      `/api/telemedicine/consultations/${id}/feedback`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getTelemedicineDashboard(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${hospital}/telemedicine/dashboard${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  }
};
