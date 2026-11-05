
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access medical records.");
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

export const medicalRecordService = {
  async getPatientMedicalHistory(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/medical-records/patients/${id}/history`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientRecords(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/medical-records/patients/${id}${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getRecord(recordId) {
    const id = requireId(recordId, "Medical record ID");

    return apiRequest(`/api/medical-records/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async createRecord(recordData) {
    if (!recordData?.patient_id) {
      throw new Error("Patient ID is required.");
    }

    if (!recordData?.record_type) {
      throw new Error("Medical record type is required.");
    }

    return apiRequest("/api/medical-records", {
      method: "POST",
      body: recordData,
      token: getToken()
    });
  },

  async updateRecord(recordId, recordData) {
    const id = requireId(recordId, "Medical record ID");

    return apiRequest(`/api/medical-records/${id}`, {
      method: "PATCH",
      body: recordData,
      token: getToken()
    });
  },

  async getDiagnoses(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/medical-records/patients/${id}/diagnoses`, {
      method: "GET",
      token: getToken()
    });
  },

  async addDiagnosis(diagnosisData) {
    if (!diagnosisData?.patient_id) {
      throw new Error("Patient ID is required.");
    }

    if (!diagnosisData?.diagnosis) {
      throw new Error("Diagnosis information is required.");
    }

    return apiRequest("/api/medical-records/diagnoses", {
      method: "POST",
      body: diagnosisData,
      token: getToken()
    });
  },

  async getTreatmentNotes(recordId) {
    const id = requireId(recordId, "Medical record ID");

    return apiRequest(`/api/medical-records/${id}/treatment-notes`, {
      method: "GET",
      token: getToken()
    });
  },

  async addTreatmentNote(noteData) {
    if (!noteData?.patient_id || !noteData?.note) {
      throw new Error("Patient ID and treatment note are required.");
    }

    return apiRequest("/api/medical-records/treatment-notes", {
      method: "POST",
      body: noteData,
      token: getToken()
    });
  },

  async getAllergies(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/medical-records/patients/${id}/allergies`, {
      method: "GET",
      token: getToken()
    });
  },

  async addAllergy(allergyData) {
    if (!allergyData?.patient_id || !allergyData?.allergen) {
      throw new Error("Patient ID and allergen are required.");
    }

    return apiRequest("/api/medical-records/allergies", {
      method: "POST",
      body: allergyData,
      token: getToken()
    });
  },

  async updateAllergy(allergyId, allergyData) {
    const id = requireId(allergyId, "Allergy ID");

    return apiRequest(`/api/medical-records/allergies/${id}`, {
      method: "PATCH",
      body: allergyData,
      token: getToken()
    });
  },

  async getClinicalObservations(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/medical-records/patients/${id}/observations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async addClinicalObservation(observationData) {
    if (!observationData?.patient_id || !observationData?.observation_type) {
      throw new Error("Patient ID and observation type are required.");
    }

    return apiRequest("/api/medical-records/observations", {
      method: "POST",
      body: observationData,
      token: getToken()
    });
  },

  async uploadAttachment(recordId, file, metadata = {}) {
    const id = requireId(recordId, "Medical record ID");

    if (!(file instanceof File)) {
      throw new Error("A valid attachment file is required.");
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("metadata", JSON.stringify(metadata));

    return apiRequest(`/api/medical-records/${id}/attachments`, {
      method: "POST",
      body: formData,
      token: getToken()
    });
  },

  async getAttachments(recordId) {
    const id = requireId(recordId, "Medical record ID");

    return apiRequest(`/api/medical-records/${id}/attachments`, {
      method: "GET",
      token: getToken()
    });
  },

  async deleteAttachment(attachmentId) {
    const id = requireId(attachmentId, "Attachment ID");

    return apiRequest(`/api/medical-records/attachments/${id}`, {
      method: "DELETE",
      token: getToken()
    });
  },

  async getMyMedicalRecords(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/medical-records/my${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  }
};
