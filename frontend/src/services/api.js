
const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "https://afya-smart-v2.onrender.com"
).replace(/\/$/, "");

const TOKEN_KEY = "afya_access_token";

export const getToken = () => sessionStorage.getItem(TOKEN_KEY);

export const saveToken = (token) => {
  if (token) {
    sessionStorage.setItem(TOKEN_KEY, token);
  }
};

export const clearToken = () => {
  sessionStorage.removeItem(TOKEN_KEY);
};

export async function apiRequest(path, options = {}) {
  const token = getToken();

  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null
        ? data.error || data.message || "Request failed"
        : data || "Request failed";

    throw new Error(message);
  }

  return data;
}

export const authApi = {
  login: (credentials) =>
    apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials)
    }),

  register: (details) =>
    apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(details)
    }),

  me: () =>
    apiRequest("/api/auth/me"),

  logout: () =>
    apiRequest("/api/auth/logout", {
      method: "POST"
    })
};

export const healthcareApi = {
  appointments: () => apiRequest("/api/appointments"),
  patients: () => apiRequest("/api/patients"),
  medicalRecords: () => apiRequest("/api/medical-records"),
  prescriptions: () => apiRequest("/api/prescriptions"),
  pharmacyMedicines: () => apiRequest("/api/pharmacy/medicines"),
  invoices: () => apiRequest("/api/billing/invoices")
};

const platformRequest = async (path, options = {}) => {
  const response = await apiRequest(`/api/platform${path}`, options);

  if (response && response.success === false) {
    throw new Error(response.message || "Platform request failed");
  }

  return response?.data ?? response;
};

export const platformApi = {
  hospitals: ({
    status = "",
    county = "",
    search = "",
    limit = 50,
    offset = 0
  } = {}) => {
    const params = new URLSearchParams();

    if (status) params.set("status", status);
    if (county) params.set("county", county);
    if (search) params.set("search", search);

    params.set("limit", String(limit));
    params.set("offset", String(offset));

    return platformRequest(`/hospitals?${params.toString()}`);
  },

  hospitalOverview: (hospitalId) =>
    platformRequest(
      `/hospitals/${encodeURIComponent(hospitalId)}`
    ),

  reviewHospital: (hospitalId, action) =>
    platformRequest(
      `/hospitals/${encodeURIComponent(hospitalId)}/review`,
      {
        method: "POST",
        body: JSON.stringify({ action })
      }
    ),

  administrators: ({ limit = 50, offset = 0 } = {}) =>
    platformRequest(
      `/administrators?limit=${limit}&offset=${offset}`
    ),

  assignAdministrator: (profileId) =>
    platformRequest("/administrators", {
      method: "POST",
      body: JSON.stringify({ profile_id: profileId })
    }),

  removeAdministrator: (profileId) =>
    platformRequest(
      `/administrators/${encodeURIComponent(profileId)}`,
      { method: "DELETE" }
    )
};
