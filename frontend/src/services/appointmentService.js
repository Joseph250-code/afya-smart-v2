
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to manage appointments.");
  }

  return token;
};

const requireId = (value, fieldName) => {
  if (!value) {
    throw new Error(`${fieldName} is required.`);
  }

  return encodeURIComponent(value);
};

export const appointmentService = {
  async getHospitals() {
    return apiRequest("/api/hospitals", {
      method: "GET"
    });
  },

  async getDoctors(hospitalId, filters = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const query = new URLSearchParams(filters).toString();

    return apiRequest(
      `/api/hospitals/${hospital}/doctors${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDoctorProfile(doctorId) {
    const doctor = requireId(doctorId, "Doctor ID");

    return apiRequest(`/api/doctors/${doctor}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getDoctorSchedule(doctorId, date) {
    const doctor = requireId(doctorId, "Doctor ID");

    if (!date) {
      throw new Error("Appointment date is required.");
    }

    const query = new URLSearchParams({ date }).toString();

    return apiRequest(`/api/doctors/${doctor}/schedule?${query}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getAvailableSlots(doctorId, date, duration) {
    const doctor = requireId(doctorId, "Doctor ID");

    if (!date) {
      throw new Error("Appointment date is required.");
    }

    const params = new URLSearchParams({ date });

    if (duration) {
      params.set("duration", String(duration));
    }

    return apiRequest(`/api/doctors/${doctor}/available-slots?${params}`, {
      method: "GET",
      token: getToken()
    });
  },

  async bookAppointment(appointmentData) {
    if (!appointmentData?.hospital_id) {
      throw new Error("Hospital selection is required.");
    }

    if (!appointmentData?.doctor_id) {
      throw new Error("Doctor selection is required.");
    }

    if (!appointmentData?.appointment_date) {
      throw new Error("Appointment date is required.");
    }

    if (!appointmentData?.appointment_time) {
      throw new Error("Appointment time is required.");
    }

    return apiRequest("/api/appointments", {
      method: "POST",
      body: appointmentData,
      token: getToken()
    });
  },

  async getMyAppointments(filters = {}) {
    const query = new URLSearchParams(filters).toString();

    return apiRequest(
      `/api/appointments/my${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getAppointment(appointmentId) {
    const id = requireId(appointmentId, "Appointment ID");

    return apiRequest(`/api/appointments/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async rescheduleAppointment(appointmentId, appointmentData) {
    const id = requireId(appointmentId, "Appointment ID");

    return apiRequest(`/api/appointments/${id}/reschedule`, {
      method: "PATCH",
      body: appointmentData,
      token: getToken()
    });
  },

  async cancelAppointment(appointmentId, reason = "") {
    const id = requireId(appointmentId, "Appointment ID");

    return apiRequest(`/api/appointments/${id}/cancel`, {
      method: "POST",
      body: { reason },
      token: getToken()
    });
  },

  async getAppointmentStatus(appointmentId) {
    const id = requireId(appointmentId, "Appointment ID");

    return apiRequest(`/api/appointments/${id}/status`, {
      method: "GET",
      token: getToken()
    });
  },

  async getQueueInformation(appointmentId) {
    const id = requireId(appointmentId, "Appointment ID");

    return apiRequest(`/api/appointments/${id}/queue`, {
      method: "GET",
      token: getToken()
    });
  },

  async getCurrentQueue(hospitalId) {
    const hospital = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${hospital}/queue`, {
      method: "GET",
      token: getToken()
    });
  }
};
