
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access doctor information.");
  }

  return token;
};

const requireId = (value, fieldName) => {
  if (!value) {
    throw new Error(`${fieldName} is required.`);
  }

  return encodeURIComponent(value);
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

export const doctorService = {
  async getDoctors(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(`/api/doctors${query ? `?${query}` : ""}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getDoctorProfile(doctorId) {
    const id = requireId(doctorId, "Doctor ID");

    return apiRequest(`/api/doctors/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getMyProfile() {
    return apiRequest("/api/doctors/me", {
      method: "GET",
      token: getToken()
    });
  },

  async updateMyProfile(profileData) {
    return apiRequest("/api/doctors/me", {
      method: "PUT",
      body: profileData,
      token: getToken()
    });
  },

  async getDepartments(hospitalId) {
    const hospital = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${hospital}/departments`, {
      method: "GET",
      token: getToken()
    });
  },

  async getSpecialisations(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(`/api/specialisations${query ? `?${query}` : ""}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getDoctorSchedule(doctorId, filters = {}) {
    const id = requireId(doctorId, "Doctor ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/doctors/${id}/schedule${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateMySchedule(scheduleData) {
    return apiRequest("/api/doctors/me/schedule", {
      method: "PUT",
      body: scheduleData,
      token: getToken()
    });
  },

  async getAvailability(doctorId, filters = {}) {
    const id = requireId(doctorId, "Doctor ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/doctors/${id}/availability${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateMyAvailability(availabilityData) {
    return apiRequest("/api/doctors/me/availability", {
      method: "PUT",
      body: availabilityData,
      token: getToken()
    });
  },

  async getMyAppointments(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/doctors/me/appointments${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getAppointmentDetails(appointmentId) {
    const id = requireId(appointmentId, "Appointment ID");

    return apiRequest(`/api/doctors/me/appointments/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getAssignedPatients(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/doctors/me/patients${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getPatientDetails(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/doctors/me/patients/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getDashboardSummary() {
    return apiRequest("/api/doctors/me/dashboard", {
      method: "GET",
      token: getToken()
    });
  }
};
