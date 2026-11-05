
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
      typeof data === "object"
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
