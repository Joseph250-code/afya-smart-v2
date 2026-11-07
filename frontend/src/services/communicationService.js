
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const communicationService = {
  async getConversations(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/communications/conversations${query ? `?${query}` : ""}`);
  },

  async getConversation(conversationId) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}`);
  },

  async createConversation(data) {
    return apiRequest("/api/communications/conversations", {
      method: "POST",
      body: data
    });
  },

  async updateConversation(conversationId, data) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async archiveConversation(conversationId) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/archive`, {
      method: "POST"
    });
  },

  async getMessages(conversationId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/messages${query ? `?${query}` : ""}`);
  },

  async sendMessage(conversationId, data) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/messages`, {
      method: "POST",
      body: data
    });
  },

  async editMessage(conversationId, messageId, data) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/messages/${id(messageId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async deleteMessage(conversationId, messageId) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/messages/${id(messageId)}`, {
      method: "DELETE"
    });
  },

  async markConversationRead(conversationId) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/read`, {
      method: "POST"
    });
  },

  async uploadMessageAttachment(conversationId, formData) {
    return apiRequest(`/api/communications/conversations/${id(conversationId)}/attachments`, {
      method: "POST",
      body: formData
    });
  },

  async getAnnouncements(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/announcements${query ? `?${query}` : ""}`);
  },

  async getAnnouncement(announcementId) {
    return apiRequest(`/api/announcements/${id(announcementId)}`);
  },

  async createAnnouncement(data) {
    return apiRequest("/api/announcements", {
      method: "POST",
      body: data
    });
  },

  async updateAnnouncement(announcementId, data) {
    return apiRequest(`/api/announcements/${id(announcementId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async publishAnnouncement(announcementId) {
    return apiRequest(`/api/announcements/${id(announcementId)}/publish`, {
      method: "POST"
    });
  },

  async cancelAnnouncement(announcementId, reason) {
    return apiRequest(`/api/announcements/${id(announcementId)}/cancel`, {
      method: "POST",
      body: { reason }
    });
  },

  async getAnnouncementRecipients(announcementId) {
    return apiRequest(`/api/announcements/${id(announcementId)}/recipients`);
  },

  async getCommunicationPreferences() {
    return apiRequest("/api/communications/preferences");
  },

  async updateCommunicationPreferences(data) {
    return apiRequest("/api/communications/preferences", {
      method: "PATCH",
      body: data
    });
  },

  async getCommunicationDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/communications/dashboard${query ? `?${query}` : ""}`);
  }
};
