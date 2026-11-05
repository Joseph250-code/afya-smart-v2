
import { apiRequest } from "./api.js";

export const settingsService = {
  async getHospitalSettings(hospitalId) {
    return apiRequest(`/api/settings/hospitals/${hospitalId}`);
  },

  async updateHospitalSettings(hospitalId, settings) {
    return apiRequest(`/api/settings/hospitals/${hospitalId}`, {
      method: "PATCH",
      body: settings
    });
  },

  async getHospitalPreferences(hospitalId) {
    return apiRequest(
      `/api/settings/hospitals/${hospitalId}/preferences`
    );
  },

  async updateHospitalPreferences(hospitalId, preferences) {
    return apiRequest(
      `/api/settings/hospitals/${hospitalId}/preferences`,
      {
        method: "PATCH",
        body: preferences
      }
    );
  },

  async getOperatingSettings(hospitalId) {
    return apiRequest(
      `/api/settings/hospitals/${hospitalId}/operations`
    );
  },

  async updateOperatingSettings(hospitalId, settings) {
    return apiRequest(
      `/api/settings/hospitals/${hospitalId}/operations`,
      {
        method: "PATCH",
        body: settings
      }
    );
  },

  async getUserSettings() {
    return apiRequest("/api/settings/me");
  },

  async updateUserSettings(settings) {
    return apiRequest("/api/settings/me", {
      method: "PATCH",
      body: settings
    });
  },

  async getLanguagePreference() {
    return apiRequest("/api/settings/me/language");
  },

  async updateLanguagePreference(language) {
    return apiRequest("/api/settings/me/language", {
      method: "PATCH",
      body: { language }
    });
  },

  async getThemePreference() {
    return apiRequest("/api/settings/me/theme");
  },

  async updateThemePreference(theme) {
    return apiRequest("/api/settings/me/theme", {
      method: "PATCH",
      body: { theme }
    });
  },

  async getAccessibilitySettings() {
    return apiRequest("/api/settings/me/accessibility");
  },

  async updateAccessibilitySettings(settings) {
    return apiRequest("/api/settings/me/accessibility", {
      method: "PATCH",
      body: settings
    });
  },

  async getNotificationPreferences() {
    return apiRequest("/api/settings/me/notifications");
  },

  async updateNotificationPreferences(preferences) {
    return apiRequest("/api/settings/me/notifications", {
      method: "PATCH",
      body: preferences
    });
  },

  async getPrivacySettings() {
    return apiRequest("/api/settings/me/privacy");
  },

  async updatePrivacySettings(settings) {
    return apiRequest("/api/settings/me/privacy", {
      method: "PATCH",
      body: settings
    });
  },

  async getConsentPreferences() {
    return apiRequest("/api/settings/me/consents");
  },

  async updateConsentPreference(consentData) {
    return apiRequest("/api/settings/me/consents", {
      method: "POST",
      body: consentData
    });
  },

  async getSecuritySettings() {
    return apiRequest("/api/settings/me/security");
  },

  async changePassword(passwordData) {
    return apiRequest("/api/settings/me/change-password", {
      method: "POST",
      body: passwordData
    });
  },

  async requestPasswordReset(email) {
    return apiRequest("/api/auth/forgot-password", {
      method: "POST",
      body: { email }
    });
  },

  async getActiveSessions() {
    return apiRequest("/api/settings/me/sessions");
  },

  async revokeSession(sessionId) {
    return apiRequest(`/api/settings/me/sessions/${sessionId}`, {
      method: "DELETE"
    });
  },

  async revokeAllOtherSessions() {
    return apiRequest("/api/settings/me/sessions/revoke-others", {
      method: "POST"
    });
  },

  async getLoginHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/settings/me/login-history${query ? `?${query}` : ""}`
    );
  },

  async getAccountProfile() {
    return apiRequest("/api/account/me");
  },

  async updateAccountProfile(profileData) {
    return apiRequest("/api/account/me", {
      method: "PATCH",
      body: profileData
    });
  },

  async requestAccountDeactivation(reason) {
    return apiRequest("/api/account/me/deactivation-request", {
      method: "POST",
      body: { reason }
    });
  },

  async requestAccountDataExport() {
    return apiRequest("/api/account/me/data-export", {
      method: "POST"
    });
  },

  async getAccountDataExportStatus(requestId) {
    return apiRequest(
      `/api/account/me/data-export/${requestId}`
    );
  },

  async getAccountActivity(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/account/me/activity${query ? `?${query}` : ""}`
    );
  },

  async getSystemSettings() {
    return apiRequest("/api/settings/system");
  },

  async updateSystemSettings(settings) {
    return apiRequest("/api/settings/system", {
      method: "PATCH",
      body: settings
    });
  },

  async getMaintenanceStatus() {
    return apiRequest("/api/settings/system/maintenance");
  },

  async getAuditSettings() {
    return apiRequest("/api/settings/audit");
  },

  async getSettingsHistory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/settings/history${query ? `?${query}` : ""}`
    );
  }
};
