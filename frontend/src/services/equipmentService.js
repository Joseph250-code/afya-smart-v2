
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const equipmentService = {
  async getEquipment(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/equipment${query ? `?${query}` : ""}`);
  },

  async getEquipmentItem(equipmentId) {
    return apiRequest(`/api/equipment/${id(equipmentId)}`);
  },

  async registerEquipment(data) {
    return apiRequest("/api/equipment", {
      method: "POST",
      body: data
    });
  },

  async updateEquipment(equipmentId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async archiveEquipment(equipmentId, reason) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/archive`, {
      method: "POST",
      body: { reason }
    });
  },

  async getCategories() {
    return apiRequest("/api/equipment/categories");
  },

  async createCategory(data) {
    return apiRequest("/api/equipment/categories", {
      method: "POST",
      body: data
    });
  },

  async getEquipmentLocations(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/equipment/locations${query ? `?${query}` : ""}`);
  },

  async allocateEquipment(equipmentId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/allocations`, {
      method: "POST",
      body: data
    });
  },

  async getEquipmentAllocations(equipmentId) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/allocations`);
  },

  async updateAllocation(equipmentId, allocationId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/allocations/${id(allocationId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async returnEquipment(equipmentId, allocationId, data = {}) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/allocations/${id(allocationId)}/return`, {
      method: "POST",
      body: data
    });
  },

  async transferEquipment(equipmentId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/transfer`, {
      method: "POST",
      body: data
    });
  },

  async getMaintenanceRecords(equipmentId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/equipment/${id(equipmentId)}/maintenance${query ? `?${query}` : ""}`);
  },

  async scheduleMaintenance(equipmentId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/maintenance`, {
      method: "POST",
      body: data
    });
  },

  async updateMaintenance(maintenanceId, data) {
    return apiRequest(`/api/equipment/maintenance/${id(maintenanceId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async completeMaintenance(maintenanceId, data) {
    return apiRequest(`/api/equipment/maintenance/${id(maintenanceId)}/complete`, {
      method: "POST",
      body: data
    });
  },

  async reportFault(equipmentId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/faults`, {
      method: "POST",
      body: data
    });
  },

  async getFaultReports(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/equipment/faults${query ? `?${query}` : ""}`);
  },

  async updateFaultReport(faultId, data) {
    return apiRequest(`/api/equipment/faults/${id(faultId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async getInspections(equipmentId) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/inspections`);
  },

  async recordInspection(equipmentId, data) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/inspections`, {
      method: "POST",
      body: data
    });
  },

  async getMaintenanceAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/equipment/alerts${query ? `?${query}` : ""}`);
  },

  async getEquipmentHistory(equipmentId) {
    return apiRequest(`/api/equipment/${id(equipmentId)}/history`);
  },

  async getEquipmentDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/equipment/dashboard${query ? `?${query}` : ""}`);
  }
};
