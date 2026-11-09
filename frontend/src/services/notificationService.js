
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access notifications.");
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

export const notificationService = {
  async getNotifications(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/notifications${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getNotification(notificationId) {
    const id = requireId(notificationId, "Notification ID");

    return apiRequest(`/api/notifications/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getUnreadNotifications() {
    return apiRequest("/api/notifications/unread", {
      method: "GET",
      token: getToken()
    });
  },

  async getUnreadCount() {
    return apiRequest("/api/notifications/unread/count", {
      method: "GET",
      token: getToken()
    });
  },

  async markAsRead(notificationId) {
    const id = requireId(notificationId, "Notification ID");

    return apiRequest(`/api/notifications/${id}/read`, {
      method: "PATCH",
      token: getToken()
    });
  },

  async markAllAsRead() {
    return apiRequest("/api/notifications/read-all", {
      method: "PATCH",
      token: getToken()
    });
  },

  async deleteNotification(notificationId) {
    const id = requireId(notificationId, "Notification ID");

    return apiRequest(`/api/notifications/${id}`, {
      method: "DELETE",
      token: getToken()
    });
  },

  async getPreferences() {
    return apiRequest("/api/notifications/preferences", {
      method: "GET",
      token: getToken()
    });
  },

  async updatePreferences(preferences) {
    if (!preferences || typeof preferences !== "object") {
      throw new Error("Valid notification preferences are required.");
    }

    return apiRequest("/api/notifications/preferences", {
      method: "PUT",
      body: preferences,
      token: getToken()
    });
  },

  async updateChannelPreferences(channels) {
    if (!channels || typeof channels !== "object") {
      throw new Error("Notification channel preferences are required.");
    }

    return apiRequest("/api/notifications/preferences/channels", {
      method: "PATCH",
      body: channels,
      token: getToken()
    });
  },

  async getMedicationReminders(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/notifications/medication-reminders${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getMedicationReminder(reminderId) {
    const id = requireId(reminderId, "Medication reminder ID");

    return apiRequest(`/api/notifications/medication-reminders/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async updateMedicationReminder(reminderId, reminderData) {
    const id = requireId(reminderId, "Medication reminder ID");

    return apiRequest(`/api/notifications/medication-reminders/${id}`, {
      method: "PATCH",
      body: reminderData,
      token: getToken()
    });
  },

  async recordMedicationTaken(reminderId, takenData = {}) {
    const id = requireId(reminderId, "Medication reminder ID");

    return apiRequest(`/api/notifications/medication-reminders/${id}/taken`, {
      method: "POST",
      body: takenData,
      token: getToken()
    });
  },

  async recordMedicationSkipped(reminderId, reason = "") {
    const id = requireId(reminderId, "Medication reminder ID");

    return apiRequest(`/api/notifications/medication-reminders/${id}/skipped`, {
      method: "POST",
      body: { reason },
      token: getToken()
    });
  },

  async getNotificationDeliveryHistory(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/notifications/delivery-history${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async retryNotification(notificationId) {
    const id = requireId(notificationId, "Notification ID");

    return apiRequest(`/api/notifications/${id}/retry`, {
      method: "POST",
      token: getToken()
    });
  },

  async registerDevice(deviceData) {
    if (!deviceData?.device_token || !deviceData?.platform) {
      throw new Error("Device token and platform are required.");
    }

    return apiRequest("/api/notifications/devices", {
      method: "POST",
      body: deviceData,
      token: getToken()
    });
  },

  async removeDevice(deviceId) {
    const id = requireId(deviceId, "Device ID");

    return apiRequest(`/api/notifications/devices/${id}`, {
      method: "DELETE",
      token: getToken()
    });
  }
};
