
import { supabase } from "./supabase";

// Production backend URL, with an optional Vite environment override.
const API_URL = (
  import.meta.env.VITE_API_URL ||
  "https://afya-smart-v2.onrender.com"
).replace(/\/$/, "");

const ACTIVE_HOSPITAL_STORAGE_KEY =
  "afya_smart_active_hospital_id";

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

function getStoredHospitalId() {
  try {
    return localStorage.getItem(
      ACTIVE_HOSPITAL_STORAGE_KEY
    );
  } catch {
    return null;
  }
}

function addHospitalContext(endpoint, hospitalId) {
  if (!hospitalId) {
    return endpoint;
  }

  // Authentication and platform-level routes do not need
  // hospital-specific context.
  if (
    endpoint.startsWith("/api/auth/") ||
    endpoint.startsWith("/api/platform/")
  ) {
    return endpoint;
  }

  const [path, fragment = ""] = endpoint.split("#");
  const separatorIndex = path.indexOf("?");

  const pathname = separatorIndex >= 0
    ? path.slice(0, separatorIndex)
    : path;

  const queryString = separatorIndex >= 0
    ? path.slice(separatorIndex + 1)
    : "";

  const params = new URLSearchParams(queryString);

  // Respect an explicitly supplied hospital_id.
  if (!params.has("hospital_id")) {
    params.set("hospital_id", hospitalId);
  }

  const updatedEndpoint =
    `${pathname}?${params.toString()}`;

  return fragment
    ? `${updatedEndpoint}#${fragment}`
    : updatedEndpoint;
}

export async function apiRequest(endpoint, options = {}) {
  const {
    hospitalId: requestedHospitalId,
    ...fetchOptions
  } = options;

  const token = await getAccessToken();

  const hospitalId =
    requestedHospitalId ||
    getStoredHospitalId();

  const requestEndpoint = addHospitalContext(
    endpoint,
    hospitalId
  );

  const headers = {
    Accept: "application/json",
    ...fetchOptions.headers
  };

  const requestOptions = { ...fetchOptions };
  const requestBody = requestOptions.body;

  const isFormData =
    typeof FormData !== "undefined" &&
    requestBody instanceof FormData;

  const isBinaryBody =
    (typeof Blob !== "undefined" && requestBody instanceof Blob) ||
    (typeof ArrayBuffer !== "undefined" && requestBody instanceof ArrayBuffer) ||
    (typeof URLSearchParams !== "undefined" && requestBody instanceof URLSearchParams);

  const isPlainObject =
    requestBody !== null &&
    typeof requestBody === "object" &&
    !isFormData &&
    !isBinaryBody &&
    !ArrayBuffer.isView(requestBody);

  // Service modules pass ordinary objects for JSON requests. fetch only
  // accepts strings or BodyInit values, so serialize those objects here.
  if (isPlainObject) {
    requestOptions.body = JSON.stringify(requestBody);
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  } else if (typeof requestBody === "string") {
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  } else if (!isFormData && !isBinaryBody && requestBody !== undefined) {
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(
    `${API_URL}${requestEndpoint}`,
    {
      ...requestOptions,
      headers
    }
  );

  const contentType = response.headers.get("content-type") || "";
  let result = {};

  if (contentType.includes("application/json")) {
    result = await response.json().catch(() => ({}));
  } else if (response.status !== 204) {
    const responseText = await response.text().catch(() => "");
    result = responseText ? { message: responseText } : {};
  }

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
      throw new Error(
        "Enter your email address to sign in."
      );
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
      await supabase.auth.signInWithPassword(
        authCredentials
      );

    if (error) {
      throw error;
    }

    if (!data.session) {
      throw new Error(
        "Unable to establish an authenticated session."
      );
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
        first_name:
          details.firstName ||
          details.first_name ||
          "",
        last_name:
          details.lastName ||
          details.last_name ||
          "",
        date_of_birth:
          details.dateOfBirth ||
          details.date_of_birth ||
          null,
        gender: details.gender || null,
        email: (details.email || "")
          .trim()
          .toLowerCase(),
        phone: details.phone,
        password: details.password,
        preferred_language:
          details.preferredLanguage || "en",
        needs_larger_text:
          Boolean(details.needsLargerText),
        terms_accepted:
          Boolean(details.termsAccepted)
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
        first_name:
          details.firstName ||
          details.first_name ||
          "",
        last_name:
          details.lastName ||
          details.last_name ||
          "",
        email: (details.email || "")
          .trim()
          .toLowerCase(),
        phone: details.phone,
        password: details.password,
        hospital_id:
          details.hospitalId ||
          details.hospital_id ||
          null,
        requested_role:
          details.requestedRole ||
          details.requested_role ||
          details.role ||
          null,
        staff_number:
          details.staffNumber ||
          details.staff_number ||
          null,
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

  memberships: () =>
    apiRequest("/api/auth/memberships"),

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
  memberships: () =>
    apiRequest("/api/hospitals/my-memberships"),

  getMemberships: () =>
    apiRequest("/api/auth/memberships")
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
    apiRequest(
      `/api/appointments/${appointmentId}/cancel`,
      {
        method: "POST"
      }
    )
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
    apiRequest(
      `/api/pharmacy/prescriptions/${prescriptionId}/dispense`,
      {
        method: "POST",
        body: JSON.stringify(data)
      }
    )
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
    apiRequest(
      `/api/notifications/${notificationId}/read`,
      {
        method: "PATCH"
      }
    )
};

export const hospitalAdminApi = {
  getHospital: (hospitalId) =>
    apiRequest(`/api/hospitals/${hospitalId}`),

  updateHospital: (hospitalId, data) =>
    apiRequest(`/api/hospitals/${hospitalId}`, {
      method: "PUT",
      body: JSON.stringify(data)
    }),

  // Hospital Administration staff directory.
  // The backend route uses g.current_hospital_id.
  getStaff: (hospitalId = null) =>
    apiRequest("/api/admin/staff", {
      hospitalId
    }),

  reviewStaffMembership: (
    hospitalId,
    membershipId,
    data
  ) =>
    apiRequest(
      `/api/hospitals/${hospitalId}/memberships/${membershipId}/review`,
      {
        method: "PATCH",
        body: JSON.stringify(data),
        hospitalId
      }
    )
};

export const platformAdminApi = {
  getHospitals: (params = "") =>
    apiRequest(`/api/platform/hospitals${params}`),

  reviewHospital: (hospitalId, data) =>
    apiRequest(
      `/api/platform/hospitals/${hospitalId}/review`,
      {
        method: "POST",
        body: JSON.stringify(data)
      }
    ),

  getPlatformAdmins: () =>
    apiRequest("/api/platform/administrators"),

  assignPlatformAdmin: (data) =>
    apiRequest("/api/platform/administrators", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  removePlatformAdmin: (profileId) =>
    apiRequest(
      `/api/platform/administrators/${profileId}`,
      {
        method: "DELETE"
      }
    )
};
