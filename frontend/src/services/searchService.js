
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const searchService = {
  async searchAll(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search?${searchParams.toString()}`);
  },

  async searchPatients(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/patients?${searchParams.toString()}`);
  },

  async searchStaff(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/staff?${searchParams.toString()}`);
  },

  async searchDoctors(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/doctors?${searchParams.toString()}`);
  },

  async searchAppointments(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/appointments?${searchParams.toString()}`);
  },

  async searchMedicines(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/medicines?${searchParams.toString()}`);
  },

  async searchDepartments(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/departments?${searchParams.toString()}`);
  },

  async searchServices(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/services?${searchParams.toString()}`);
  },

  async searchMedicalRecords(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/medical-records?${searchParams.toString()}`);
  },

  async searchLaboratoryTests(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/laboratory-tests?${searchParams.toString()}`);
  },

  async searchSuppliers(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/suppliers?${searchParams.toString()}`);
  },

  async getSearchSuggestions(query, params = {}) {
    const searchParams = new URLSearchParams({
      q: query,
      ...params
    });

    return apiRequest(`/api/search/suggestions?${searchParams.toString()}`);
  },

  async getRecentSearches(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/search/recent${query ? `?${query}` : ""}`);
  },

  async clearRecentSearches() {
    return apiRequest("/api/search/recent", {
      method: "DELETE"
    });
  },

  async getSavedSearches() {
    return apiRequest("/api/search/saved");
  },

  async saveSearch(data) {
    return apiRequest("/api/search/saved", {
      method: "POST",
      body: data
    });
  },

  async deleteSavedSearch(searchId) {
    return apiRequest(`/api/search/saved/${id(searchId)}`, {
      method: "DELETE"
    });
  }
};
