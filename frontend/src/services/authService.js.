import { apiRequest } from "./api.js";

export const authService = {
  async login(credentials) {
    const response = await apiRequest("/api/auth/login", {
      method: "POST",
      body: {
        identifier: credentials.identifier,
        password: credentials.password
      }
    });

    if (response.token) {
      localStorage.setItem("afya_access_token", response.token);
    }

    if (response.refresh_token) {
      localStorage.setItem("afya_refresh_token", response.refresh_token);
    }

    if (response.user) {
      localStorage.setItem("afya_user", JSON.stringify(response.user));
    }

    return response;
  },

  async registerPatient(patientData) {
    return apiRequest("/api/auth/register/patient", {
      method: "POST",
      body: patientData
    });
  },

  async registerStaff(staffData) {
    return apiRequest("/api/auth/register/staff", {
      method: "POST",
      body: staffData
    });
  },

  async recoverPassword(email) {
    return apiRequest("/api/auth/forgot-password", {
      method: "POST",
      body: { email }
    });
  },

  async resetPassword(data) {
    return apiRequest("/api/auth/reset-password", {
      method: "POST",
      body: data
    });
  },

  async getCurrentUser() {
    const token = this.getAccessToken();

    if (!token) {
      return null;
    }

    return apiRequest("/api/auth/me", {
      method: "GET",
      token
    });
  },

  async refreshSession() {
    const refreshToken = this.getRefreshToken();

    if (!refreshToken) {
      throw new Error("Your session has expired. Please log in again.");
    }

    const response = await apiRequest("/api/auth/refresh", {
      method: "POST",
      body: {
        refresh_token: refreshToken
      }
    });

    if (response.token) {
      localStorage.setItem("afya_access_token", response.token);
    }

    if (response.refresh_token) {
      localStorage.setItem("afya_refresh_token", response.refresh_token);
    }

    return response;
  },

  getAccessToken() {
    return localStorage.getItem("afya_access_token");
  },

  getRefreshToken() {
    return localStorage.getItem("afya_refresh_token");
  },

  getStoredUser() {
    const user = localStorage.getItem("afya_user");

    if (!user) {
      return null;
    }

    try {
      return JSON.parse(user);
    } catch {
      localStorage.removeItem("afya_user");
      return null;
    }
  },

  isAuthenticated() {
    return Boolean(this.getAccessToken());
  },

  logout() {
    localStorage.removeItem("afya_access_token");
    localStorage.removeItem("afya_refresh_token");
    localStorage.removeItem("afya_user");
  }
};
