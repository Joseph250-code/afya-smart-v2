
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access laboratory services.");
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

export const laboratoryService = {
  async getLaboratories(hospitalId) {
    const hospital = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${hospital}/laboratories`, {
      method: "GET",
      token: getToken()
    });
  },

  async getTestCatalogue(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/laboratory/tests${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getTestDetails(testId) {
    const id = requireId(testId, "Laboratory test ID");

    return apiRequest(`/api/laboratory/tests/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getTestRequests(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/laboratory/requests${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getTestRequest(requestId) {
    const id = requireId(requestId, "Laboratory request ID");

    return apiRequest(`/api/laboratory/requests/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async createTestRequest(requestData) {
    if (!requestData?.patient_id || !Array.isArray(requestData?.tests) || requestData.tests.length === 0) {
      throw new Error("Patient information and at least one laboratory test are required.");
    }

    return apiRequest("/api/laboratory/requests", {
      method: "POST",
      body: requestData,
      token: getToken()
    });
  },

  async getPatientTestRequests(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${id}/laboratory/requests${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateRequestStatus(requestId, statusData) {
    const id = requireId(requestId, "Laboratory request ID");

    if (!statusData?.status) {
      throw new Error("A laboratory request status is required.");
    }

    return apiRequest(`/api/laboratory/requests/${id}/status`, {
      method: "PATCH",
      body: statusData,
      token: getToken()
    });
  },

  async recordSampleCollection(requestId, sampleData) {
    const id = requireId(requestId, "Laboratory request ID");

    if (!sampleData?.sample_type) {
      throw new Error("Sample type is required.");
    }

    return apiRequest(`/api/laboratory/requests/${id}/samples`, {
      method: "POST",
      body: sampleData,
      token: getToken()
    });
  },

  async getSamples(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/laboratory/samples${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateSampleStatus(sampleId, statusData) {
    const id = requireId(sampleId, "Sample ID");

    if (!statusData?.status) {
      throw new Error("Sample status is required.");
    }

    return apiRequest(`/api/laboratory/samples/${id}/status`, {
      method: "PATCH",
      body: statusData,
      token: getToken()
    });
  },

  async getResults(requestId) {
    const id = requireId(requestId, "Laboratory request ID");

    return apiRequest(`/api/laboratory/requests/${id}/results`, {
      method: "GET",
      token: getToken()
    });
  },

  async recordResults(requestId, resultsData) {
    const id = requireId(requestId, "Laboratory request ID");

    if (!Array.isArray(resultsData?.results) || resultsData.results.length === 0) {
      throw new Error("At least one laboratory result is required.");
    }

    return apiRequest(`/api/laboratory/requests/${id}/results`, {
      method: "POST",
      body: resultsData,
      token: getToken()
    });
  },

  async updateResult(resultId, resultData) {
    const id = requireId(resultId, "Laboratory result ID");

    return apiRequest(`/api/laboratory/results/${id}`, {
      method: "PATCH",
      body: resultData,
      token: getToken()
    });
  },

  async verifyResults(requestId, verificationData = {}) {
    const id = requireId(requestId, "Laboratory request ID");

    return apiRequest(`/api/laboratory/requests/${id}/verify`, {
      method: "POST",
      body: verificationData,
      token: getToken()
    });
  },

  async releaseResults(requestId, releaseData = {}) {
    const id = requireId(requestId, "Laboratory request ID");

    return apiRequest(`/api/laboratory/requests/${id}/release`, {
      method: "POST",
      body: releaseData,
      token: getToken()
    });
  },

  async uploadReport(requestId, file, metadata = {}) {
    const id = requireId(requestId, "Laboratory request ID");

    if (!(file instanceof File)) {
      throw new Error("A valid laboratory report file is required.");
    }

    const formData = new FormData();

    formData.append("file", file);
    formData.append("metadata", JSON.stringify(metadata));

    return apiRequest(`/api/laboratory/requests/${id}/reports`, {
      method: "POST",
      body: formData,
      token: getToken()
    });
  },

  async getReports(requestId) {
    const id = requireId(requestId, "Laboratory request ID");

    return apiRequest(`/api/laboratory/requests/${id}/reports`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientResults(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${id}/laboratory/results${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDashboardSummary(laboratoryId) {
    const id = requireId(laboratoryId, "Laboratory ID");

    return apiRequest(`/api/laboratories/${id}/dashboard`, {
      method: "GET",
      token: getToken()
    });
  }
};
