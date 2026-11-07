
import { supabase } from "./supabase";

// Production backend URL, with an optional Vite environment override.
const API_URL = (
  import.meta.env.VITE_API_URL ||
  "https://afya-smart-v2.onrender.com"
).replace(/\/$/, "");

async function getAccessToken() {
  const {
    data: { session },
    error
  } = await supabase.auth.getSession();

  if (error) {
    throw error;
  }

  return session?.access_token || null;
}

export async function apiRequest(endpoint, options = {}) {
  const token = await getAccessToken();

  const headers = {
    Accept: "application/json",
    ...options.headers
  };

  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message ||
      result.error ||
      result.detail ||
      `Request failed with status ${response.status}.`
    );
  }

  return result;
}

export const authApi = {
  login: async (credentials) => {
    const identifier = (
      credentials.email ||
      credentials.identifier ||
      ""
    ).trim();

    if (!identifier) {
      throw new Error("Enter your email address to sign in.");
    }

    const authCredentials = identifier.includes("@")
      ? {
          email: identifier.toLowerCase(),
          password: credentials.password
        }
      : {
          phone: identifier,
          password: credentials.password
        };

    const { data, error } =
      await supabase.auth.signInWithPassword(authCredentials);

    if (error) {
      throw error;
    }

    if (!data.session) {
      throw new Error("Unable to establish an authenticated session.");
    }

    return {
      session: data.session,
      access_token: data.session.access_token,
      user: data.user
    };
  },

  registerPatient: (details) => {
    const fullName =
      details.full_name ||
      [details.firstName, details.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();

    return apiRequest("/api/auth/register/patient", {
      method: "POST",
      body: JSON.stringify({
        full_name: fullName,
        first_name: details.firstName || details.first_name || "",
        last_name: details.lastName || details.last_name || "",
        date_of_birth:
          details.dateOfBirth || details.date_of_birth || null,
        gender: details.gender || null,
        email: (details.email || "").trim().toLowerCase(),
        phone: details.phone,
        password: details.password,
        preferred_language: details.preferredLanguage || "en",
        needs_larger_text: Boolean(details.needsLargerText),
        terms_accepted: Boolean(details.termsAccepted)
      })
    });
  },

  registerStaff: (details) => {
    const fullName =
      details.full_name ||
      [details.firstName, details.lastName]
        .filter(Boolean)
        .join(" ")
        .trim();

    return apiRequest("/api/auth/register/staff", {
      method: "POST",
      body: JSON.stringify({
        full_name: fullName,
        first_name: details.firstName || details.first_name || "",
        last_name: details.lastName || details.last_name || "",
        email: (details.email || "").trim().toLowerCase(),
        phone: details.phone,
        password: details.password,
        hospital_id: details.hospitalId || details.hospital_id || null,
        requested_role:
          details.requestedRole ||
          details.requested_role ||
          details.role ||
          null,
        staff_number: details.staffNumber || details.staff_number || null,
        professional_registration_number:
          details.professionalRegistrationNumber ||
          details.professional_registration_number ||
          null,
        department: details.department || null
      })
    });
  },

  me: () => apiRequest("/api/auth/me"),

  profile: () => apiRequest("/api/auth/me"),

  memberships: () => apiRequest("/api/auth/memberships"),

  forgotPassword: (email) =>
    apiRequest("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({
        email: email.trim().toLowerCase()
      })
    }),

  logout: async () => {
    const token = await getAccessToken();

    try {
      if (token) {
        await apiRequest("/api/auth/logout", {
          method: "POST"
        });
      }
    } finally {
      const { error } = await supabase.auth.signOut();

      if (error) {
        throw error;
      }
    }
  }
};

export const hospitalApi = {
  memberships: () => apiRequest("/api/hospitals/my-memberships"),

  getMemberships: () => apiRequest("/api/auth/memberships")
};

export const patientApi = {
  getPatients: (params = "") =>
    apiRequest(`/api/patients${params}`),

  getPatient: (patientId) =>
    apiRequest(`/api/patients/${patientId}`),

  createPatient: (data) =>
    apiRequest("/api/patients", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  updatePatient: (patientId, data) =>
    apiRequest(`/api/patients/${patientId}`, {
      method: "PUT",
      body: JSON.stringify(data)
    })
};

export const appointmentApi = {
  getAppointments: (params = "") =>
    apiRequest(`/api/appointments${params}`),

  getAppointment: (appointmentId) =>
    apiRequest(`/api/appointments/${appointmentId}`),

  createAppointment: (data) =>
    apiRequest("/api/appointments", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  updateAppointment: (appointmentId, data) =>
    apiRequest(`/api/appointments/${appointmentId}`, {
      method: "PUT",
      body: JSON.stringify(data)
    }),

  cancelAppointment: (appointmentId) =>
    apiRequest(`/api/appointments/${appointmentId}/cancel`, {
      method: "POST"
    })
};

export const doctorApi = {
  getDoctors: (params = "") =>
    apiRequest(`/api/doctors${params}`),

  getDoctor: (doctorId) =>
    apiRequest(`/api/doctors/${doctorId}`)
};

export const prescriptionApi = {
  getPrescriptions: (params = "") =>
    apiRequest(`/api/prescriptions${params}`),

  getPrescription: (prescriptionId) =>
    apiRequest(`/api/prescriptions/${prescriptionId}`),

  createPrescription: (data) =>
    apiRequest("/api/prescriptions", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  updatePrescription: (prescriptionId, data) =>
    apiRequest(`/api/prescriptions/${prescriptionId}`, {
      method: "PUT",
      body: JSON.stringify(data)
    })
};

export const pharmacyApi = {
  getStock: (params = "") =>
    apiRequest(`/api/pharmacy/stock${params}`),

  getPrescriptions: () =>
    apiRequest("/api/pharmacy/prescriptions"),

  dispensePrescription: (prescriptionId, data = {}) =>
    apiRequest(`/api/pharmacy/prescriptions/${prescriptionId}/dispense`, {
      method: "POST",
      body: JSON.stringify(data)
    })
};

export const laboratoryApi = {
  getTests: (params = "") =>
    apiRequest(`/api/laboratory/tests${params}`),

  getOrders: (params = "") =>
    apiRequest(`/api/laboratory/orders${params}`),

  createOrder: (data) =>
    apiRequest("/api/laboratory/orders", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  updateOrder: (orderId, data) =>
    apiRequest(`/api/laboratory/orders/${orderId}`, {
      method: "PUT",
      body: JSON.stringify(data)
    })
};

export const billingApi = {
  getInvoices: (params = "") =>
    apiRequest(`/api/billing/invoices${params}`),

  getInvoice: (invoiceId) =>
    apiRequest(`/api/billing/invoices/${invoiceId}`),

  createInvoice: (data) =>
    apiRequest("/api/billing/invoices", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  getPayments: (params = "") =>
    apiRequest(`/api/billing/payments${params}`),

  createPayment: (data) =>
    apiRequest("/api/billing/payments", {
      method: "POST",
      body: JSON.stringify(data)
    })
};

export const notificationApi = {
  getNotifications: (params = "") =>
    apiRequest(`/api/notifications${params}`),

  markAsRead: (notificationId) =>
    apiRequest(`/api/notifications/${notificationId}/read`, {
      method: "PATCH"
    })
};

export const hospitalAdminApi = {
  getHospital: (hospitalId) =>
    apiRequest(`/api/hospitals/${hospitalId}`),

  updateHospital: (hospitalId, data) =>
    apiRequest(`/api/hospitals/${hospitalId}`, {
      method: "PUT",
      body: JSON.stringify(data)
    }),

  getStaff: (hospitalId) =>
    apiRequest(`/api/hospitals/${hospitalId}/memberships`),

  reviewStaffMembership: (hospitalId, membershipId, data) =>
    apiRequest(
      `/api/hospitals/${hospitalId}/memberships/${membershipId}/review`,
      {
        method: "PATCH",
        body: JSON.stringify(data)
      }
    )
};

export const platformAdminApi = {
  getHospitals: (params = "") =>
    apiRequest(`/api/platform/hospitals${params}`),

  reviewHospital: (hospitalId, data) =>
    apiRequest(`/api/platform/hospitals/${hospitalId}/review`, {
      method: "POST",
      body: JSON.stringify(data)
    }),

  getPlatformAdmins: () =>
    apiRequest("/api/platform/administrators"),

  assignPlatformAdmin: (data) =>
    apiRequest("/api/platform/administrators", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  removePlatformAdmin: (profileId) =>
    apiRequest(`/api/platform/administrators/${profileId}`, {
      method: "DELETE"
    })
};
