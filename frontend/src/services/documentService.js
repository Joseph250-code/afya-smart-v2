
import { apiRequest } from "./api.js";

export const documentService = {
  async uploadDocument(file, metadata = {}) {
    const formData = new FormData();

    formData.append("file", file);

    Object.entries(metadata).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(
          key,
          typeof value === "object" ? JSON.stringify(value) : String(value)
        );
      }
    });

    return apiRequest("/api/documents/upload", {
      method: "POST",
      body: formData
    });
  },

  async getDocuments(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/documents${query ? `?${query}` : ""}`
    );
  },

  async getDocument(documentId) {
    return apiRequest(`/api/documents/${documentId}`);
  },

  async updateDocumentMetadata(documentId, metadata) {
    return apiRequest(`/api/documents/${documentId}/metadata`, {
      method: "PATCH",
      body: metadata
    });
  },

  async getDocumentDownloadUrl(documentId) {
    return apiRequest(
      `/api/documents/${documentId}/download-url`
    );
  },

  async downloadDocument(documentId) {
    const token = localStorage.getItem("afya_access_token");

    const response = await fetch(
      `${(import.meta.env.VITE_API_BASE_URL || "http://localhost:5000").replace(/\/+$/, "")}/api/documents/${documentId}/download`,
      {
        method: "GET",
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {}
      }
    );

    if (!response.ok) {
      let message = "Unable to download the document.";

      try {
        const data = await response.json();
        message = data.message || data.error || message;
      } catch {
        message = "Unable to download the document.";
      }

      throw new Error(message);
    }

    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = `afya-smart-document-${documentId}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(downloadUrl);

    return true;
  },

  async deleteDocument(documentId, reason) {
    return apiRequest(`/api/documents/${documentId}`, {
      method: "DELETE",
      body: { reason }
    });
  },

  async getPatientDocuments(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/patients/${patientId}/documents${query ? `?${query}` : ""}`
    );
  },

  async getMyDocuments(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/patients/me/documents${query ? `?${query}` : ""}`
    );
  },

  async uploadPatientDocument(patientId, file, metadata = {}) {
    const formData = new FormData();

    formData.append("file", file);
    formData.append("patient_id", patientId);

    Object.entries(metadata).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(
          key,
          typeof value === "object" ? JSON.stringify(value) : String(value)
        );
      }
    });

    return apiRequest("/api/patient-documents/upload", {
      method: "POST",
      body: formData
    });
  },

  async getMedicalAttachments(recordId) {
    return apiRequest(
      `/api/medical-records/${recordId}/attachments`
    );
  },

  async uploadMedicalAttachment(recordId, file, metadata = {}) {
    const formData = new FormData();

    formData.append("file", file);

    Object.entries(metadata).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(
          key,
          typeof value === "object" ? JSON.stringify(value) : String(value)
        );
      }
    });

    return apiRequest(
      `/api/medical-records/${recordId}/attachments`,
      {
        method: "POST",
        body: formData
      }
    );
  },

  async getStaffDocuments(staffId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/staff/${staffId}/documents${query ? `?${query}` : ""}`
    );
  },

  async uploadStaffDocument(staffId, file, metadata = {}) {
    const formData = new FormData();

    formData.append("file", file);

    Object.entries(metadata).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(
          key,
          typeof value === "object" ? JSON.stringify(value) : String(value)
        );
      }
    });

    return apiRequest(
      `/api/staff/${staffId}/documents`,
      {
        method: "POST",
        body: formData
      }
    );
  },

  async getConsentForms(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/consent-forms${query ? `?${query}` : ""}`
    );
  },

  async getConsentForm(formId) {
    return apiRequest(`/api/consent-forms/${formId}`);
  },

  async createConsentForm(formData) {
    return apiRequest("/api/consent-forms", {
      method: "POST",
      body: formData
    });
  },

  async getPatientConsents(patientId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/patients/${patientId}/consents${query ? `?${query}` : ""}`
    );
  },

  async getMyConsents() {
    return apiRequest("/api/patients/me/consents");
  },

  async recordConsent(consentData) {
    return apiRequest("/api/consents", {
      method: "POST",
      body: consentData
    });
  },

  async withdrawConsent(consentId, withdrawalData) {
    return apiRequest(
      `/api/consents/${consentId}/withdraw`,
      {
        method: "POST",
        body: withdrawalData
      }
    );
  },

  async getHospitalDocuments(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/hospitals/${hospitalId}/documents${query ? `?${query}` : ""}`
    );
  },

  async uploadHospitalDocument(hospitalId, file, metadata = {}) {
    const formData = new FormData();

    formData.append("file", file);

    Object.entries(metadata).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(
          key,
          typeof value === "object" ? JSON.stringify(value) : String(value)
        );
      }
    });

    return apiRequest(
      `/api/hospitals/${hospitalId}/documents`,
      {
        method: "POST",
        body: formData
      }
    );
  },

  async getDocumentAccessHistory(documentId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/documents/${documentId}/access-history${query ? `?${query}` : ""}`
    );
  },

  async getDocumentPermissions(documentId) {
    return apiRequest(
      `/api/documents/${documentId}/permissions`
    );
  },

  async updateDocumentPermissions(documentId, permissions) {
    return apiRequest(
      `/api/documents/${documentId}/permissions`,
      {
        method: "PATCH",
        body: permissions
      }
    );
  },

  async grantDocumentAccess(documentId, accessData) {
    return apiRequest(
      `/api/documents/${documentId}/access`,
      {
        method: "POST",
        body: accessData
      }
    );
  },

  async revokeDocumentAccess(documentId, accessId) {
    return apiRequest(
      `/api/documents/${documentId}/access/${accessId}`,
      {
        method: "DELETE"
      }
    );
  },

  async getDocumentCategories() {
    return apiRequest("/api/documents/categories");
  },

  async getDocumentDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/documents/dashboard${query ? `?${query}` : ""}`
    );
  }
};
