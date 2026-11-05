
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const departmentService = {
  async getDepartments(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/hospitals/${id(hospitalId)}/departments${query ? `?${query}` : ""}`);
  },

  async getDepartment(departmentId) {
    return apiRequest(`/api/departments/${id(departmentId)}`);
  },

  async createDepartment(hospitalId, data) {
    return apiRequest(`/api/hospitals/${id(hospitalId)}/departments`, {
      method: "POST",
      body: data
    });
  },

  async updateDepartment(departmentId, data) {
    return apiRequest(`/api/departments/${id(departmentId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async deactivateDepartment(departmentId, reason) {
    return apiRequest(`/api/departments/${id(departmentId)}/deactivate`, {
      method: "POST",
      body: { reason }
    });
  },

  async getWards(departmentId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/departments/${id(departmentId)}/wards${query ? `?${query}` : ""}`);
  },

  async getWard(wardId) {
    return apiRequest(`/api/wards/${id(wardId)}`);
  },

  async createWard(departmentId, data) {
    return apiRequest(`/api/departments/${id(departmentId)}/wards`, {
      method: "POST",
      body: data
    });
  },

  async updateWard(wardId, data) {
    return apiRequest(`/api/wards/${id(wardId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getRooms(wardId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/wards/${id(wardId)}/rooms${query ? `?${query}` : ""}`);
  },

  async createRoom(wardId, data) {
    return apiRequest(`/api/wards/${id(wardId)}/rooms`, {
      method: "POST",
      body: data
    });
  },

  async updateRoom(roomId, data) {
    return apiRequest(`/api/rooms/${id(roomId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getBeds(roomId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/rooms/${id(roomId)}/beds${query ? `?${query}` : ""}`);
  },

  async createBed(roomId, data) {
    return apiRequest(`/api/rooms/${id(roomId)}/beds`, {
      method: "POST",
      body: data
    });
  },

  async updateBed(bedId, data) {
    return apiRequest(`/api/beds/${id(bedId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getBedAvailability(hospitalId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/hospitals/${id(hospitalId)}/beds/availability${query ? `?${query}` : ""}`);
  },

  async assignPatientToBed(bedId, data) {
    return apiRequest(`/api/beds/${id(bedId)}/assign`, {
      method: "POST",
      body: data
    });
  },

  async dischargePatientFromBed(bedId, data) {
    return apiRequest(`/api/beds/${id(bedId)}/discharge`, {
      method: "POST",
      body: data
    });
  },

  async transferPatientBed(bedId, data) {
    return apiRequest(`/api/beds/${id(bedId)}/transfer`, {
      method: "POST",
      body: data
    });
  },

  async getDepartmentStaff(departmentId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/departments/${id(departmentId)}/staff${query ? `?${query}` : ""}`);
  },

  async getDepartmentDashboard(departmentId) {
    return apiRequest(`/api/departments/${id(departmentId)}/dashboard`);
  }
};
