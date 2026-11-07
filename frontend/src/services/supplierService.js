
import { apiRequest } from "./api.js";

const id = value => encodeURIComponent(String(value));

export const supplierService = {
  async getSuppliers(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/suppliers${query ? `?${query}` : ""}`);
  },

  async getSupplier(supplierId) {
    return apiRequest(`/api/suppliers/${id(supplierId)}`);
  },

  async createSupplier(data) {
    return apiRequest("/api/suppliers", {
      method: "POST",
      body: data
    });
  },

  async updateSupplier(supplierId, data) {
    return apiRequest(`/api/suppliers/${id(supplierId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async deactivateSupplier(supplierId, reason) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/deactivate`, {
      method: "POST",
      body: { reason }
    });
  },

  async reactivateSupplier(supplierId) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/reactivate`, {
      method: "POST"
    });
  },

  async getSupplierContacts(supplierId) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contacts`);
  },

  async addSupplierContact(supplierId, data) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contacts`, {
      method: "POST",
      body: data
    });
  },

  async updateSupplierContact(supplierId, contactId, data) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contacts/${id(contactId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async deleteSupplierContact(supplierId, contactId) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contacts/${id(contactId)}`, {
      method: "DELETE"
    });
  },

  async getQuotations(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/supplier-quotations${query ? `?${query}` : ""}`);
  },

  async getQuotation(quotationId) {
    return apiRequest(`/api/supplier-quotations/${id(quotationId)}`);
  },

  async createQuotationRequest(data) {
    return apiRequest("/api/supplier-quotations", {
      method: "POST",
      body: data
    });
  },

  async submitSupplierQuotation(quotationId, data) {
    return apiRequest(`/api/supplier-quotations/${id(quotationId)}/submissions`, {
      method: "POST",
      body: data
    });
  },

  async compareQuotations(requestId) {
    return apiRequest(`/api/supplier-quotations/${id(requestId)}/compare`);
  },

  async approveQuotation(quotationId, data = {}) {
    return apiRequest(`/api/supplier-quotations/${id(quotationId)}/approve`, {
      method: "POST",
      body: data
    });
  },

  async rejectQuotation(quotationId, reason) {
    return apiRequest(`/api/supplier-quotations/${id(quotationId)}/reject`, {
      method: "POST",
      body: { reason }
    });
  },

  async getContracts(supplierId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/suppliers/${id(supplierId)}/contracts${query ? `?${query}` : ""}`);
  },

  async createContract(supplierId, data) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contracts`, {
      method: "POST",
      body: data
    });
  },

  async updateContract(supplierId, contractId, data) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contracts/${id(contractId)}`, {
      method: "PATCH",
      body: data
    });
  },

  async terminateContract(supplierId, contractId, reason) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/contracts/${id(contractId)}/terminate`, {
      method: "POST",
      body: { reason }
    });
  },

  async getPurchaseHistory(supplierId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/suppliers/${id(supplierId)}/purchases${query ? `?${query}` : ""}`);
  },

  async getSupplierPayments(supplierId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/suppliers/${id(supplierId)}/payments${query ? `?${query}` : ""}`);
  },

  async recordSupplierPayment(supplierId, data) {
    return apiRequest(`/api/suppliers/${id(supplierId)}/payments`, {
      method: "POST",
      body: data
    });
  },

  async getSupplierPerformance(supplierId, params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/suppliers/${id(supplierId)}/performance${query ? `?${query}` : ""}`);
  },

  async getSupplierDashboard(params = {}) {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/api/suppliers/dashboard${query ? `?${query}` : ""}`);
  }
};
