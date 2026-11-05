
import { apiRequest } from "./api.js";

export const inventoryService = {
  async getInventory(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory${query ? `?${query}` : ""}`
    );
  },

  async getInventoryItem(itemId) {
    return apiRequest(`/api/inventory/${itemId}`);
  },

  async createInventoryItem(itemData) {
    return apiRequest("/api/inventory", {
      method: "POST",
      body: itemData
    });
  },

  async updateInventoryItem(itemId, updates) {
    return apiRequest(`/api/inventory/${itemId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async archiveInventoryItem(itemId, reason) {
    return apiRequest(`/api/inventory/${itemId}/archive`, {
      method: "POST",
      body: { reason }
    });
  },

  async getInventoryCategories() {
    return apiRequest("/api/inventory/categories");
  },

  async createInventoryCategory(categoryData) {
    return apiRequest("/api/inventory/categories", {
      method: "POST",
      body: categoryData
    });
  },

  async updateInventoryCategory(categoryId, updates) {
    return apiRequest(
      `/api/inventory/categories/${categoryId}`,
      {
        method: "PATCH",
        body: updates
      }
    );
  },

  async getInventoryByDepartment(departmentId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/departments/${departmentId}${query ? `?${query}` : ""}`
    );
  },

  async getInventoryByLocation(locationId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/locations/${locationId}${query ? `?${query}` : ""}`
    );
  },

  async getStockLevels(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/stock-levels${query ? `?${query}` : ""}`
    );
  },

  async updateStockLevel(itemId, stockData) {
    return apiRequest(
      `/api/inventory/${itemId}/stock-level`,
      {
        method: "PATCH",
        body: stockData
      }
    );
  },

  async recordStockMovement(movementData) {
    return apiRequest("/api/inventory/stock-movements", {
      method: "POST",
      body: movementData
    });
  },

  async getStockMovements(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/stock-movements${query ? `?${query}` : ""}`
    );
  },

  async getItemMovementHistory(itemId, params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/${itemId}/movement-history${query ? `?${query}` : ""}`
    );
  },

  async transferStock(transferData) {
    return apiRequest("/api/inventory/transfers", {
      method: "POST",
      body: transferData
    });
  },

  async getStockTransfers(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/transfers${query ? `?${query}` : ""}`
    );
  },

  async approveStockTransfer(transferId, approvalData = {}) {
    return apiRequest(
      `/api/inventory/transfers/${transferId}/approve`,
      {
        method: "POST",
        body: approvalData
      }
    );
  },

  async receiveStockTransfer(transferId, receivingData) {
    return apiRequest(
      `/api/inventory/transfers/${transferId}/receive`,
      {
        method: "POST",
        body: receivingData
      }
    );
  },

  async getSuppliers(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/suppliers${query ? `?${query}` : ""}`
    );
  },

  async getSupplier(supplierId) {
    return apiRequest(`/api/inventory/suppliers/${supplierId}`);
  },

  async createSupplier(supplierData) {
    return apiRequest("/api/inventory/suppliers", {
      method: "POST",
      body: supplierData
    });
  },

  async updateSupplier(supplierId, updates) {
    return apiRequest(
      `/api/inventory/suppliers/${supplierId}`,
      {
        method: "PATCH",
        body: updates
      }
    );
  },

  async deactivateSupplier(supplierId, reason) {
    return apiRequest(
      `/api/inventory/suppliers/${supplierId}/deactivate`,
      {
        method: "POST",
        body: { reason }
      }
    );
  },

  async getPurchaseOrders(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/purchase-orders${query ? `?${query}` : ""}`
    );
  },

  async getPurchaseOrder(orderId) {
    return apiRequest(
      `/api/inventory/purchase-orders/${orderId}`
    );
  },

  async createPurchaseOrder(orderData) {
    return apiRequest("/api/inventory/purchase-orders", {
      method: "POST",
      body: orderData
    });
  },

  async updatePurchaseOrder(orderId, updates) {
    return apiRequest(
      `/api/inventory/purchase-orders/${orderId}`,
      {
        method: "PATCH",
        body: updates
      }
    );
  },

  async submitPurchaseOrder(orderId) {
    return apiRequest(
      `/api/inventory/purchase-orders/${orderId}/submit`,
      {
        method: "POST"
      }
    );
  },

  async approvePurchaseOrder(orderId, approvalData = {}) {
    return apiRequest(
      `/api/inventory/purchase-orders/${orderId}/approve`,
      {
        method: "POST",
        body: approvalData
      }
    );
  },

  async rejectPurchaseOrder(orderId, rejectionData) {
    return apiRequest(
      `/api/inventory/purchase-orders/${orderId}/reject`,
      {
        method: "POST",
        body: rejectionData
      }
    );
  },

  async receivePurchaseOrder(orderId, receivingData) {
    return apiRequest(
      `/api/inventory/purchase-orders/${orderId}/receive`,
      {
        method: "POST",
        body: receivingData
      }
    );
  },

  async getLowStockAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/alerts/low-stock${query ? `?${query}` : ""}`
    );
  },

  async getOutOfStockAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/alerts/out-of-stock${query ? `?${query}` : ""}`
    );
  },

  async getExpiringStockAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/alerts/expiring${query ? `?${query}` : ""}`
    );
  },

  async getMaintenanceAlerts(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/alerts/maintenance${query ? `?${query}` : ""}`
    );
  },

  async acknowledgeAlert(alertId, acknowledgementData = {}) {
    return apiRequest(
      `/api/inventory/alerts/${alertId}/acknowledge`,
      {
        method: "POST",
        body: acknowledgementData
      }
    );
  },

  async getEquipment(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/equipment${query ? `?${query}` : ""}`
    );
  },

  async getEquipmentItem(equipmentId) {
    return apiRequest(
      `/api/inventory/equipment/${equipmentId}`
    );
  },

  async registerEquipment(equipmentData) {
    return apiRequest("/api/inventory/equipment", {
      method: "POST",
      body: equipmentData
    });
  },

  async updateEquipment(equipmentId, updates) {
    return apiRequest(
      `/api/inventory/equipment/${equipmentId}`,
      {
        method: "PATCH",
        body: updates
      }
    );
  },

  async assignEquipment(equipmentId, assignmentData) {
    return apiRequest(
      `/api/inventory/equipment/${equipmentId}/assign`,
      {
        method: "POST",
        body: assignmentData
      }
    );
  },

  async getEquipmentMaintenance(equipmentId) {
    return apiRequest(
      `/api/inventory/equipment/${equipmentId}/maintenance`
    );
  },

  async scheduleEquipmentMaintenance(equipmentId, maintenanceData) {
    return apiRequest(
      `/api/inventory/equipment/${equipmentId}/maintenance`,
      {
        method: "POST",
        body: maintenanceData
      }
    );
  },

  async recordEquipmentMaintenance(equipmentId, maintenanceData) {
    return apiRequest(
      `/api/inventory/equipment/${equipmentId}/maintenance/record`,
      {
        method: "POST",
        body: maintenanceData
      }
    );
  },

  async getInventoryReports(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/reports${query ? `?${query}` : ""}`
    );
  },

  async getInventoryDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/dashboard${query ? `?${query}` : ""}`
    );
  },

  async getInventoryValuation(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/inventory/valuation${query ? `?${query}` : ""}`
    );
  }
};
