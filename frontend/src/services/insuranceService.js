
import { apiRequest } from "./api.js";

export const insuranceService = {
  async getProviders(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/insurance/providers${query ? `?${query}` : ""}`
    );
  },

  async getProvider(providerId) {
    return apiRequest(`/api/insurance/providers/${providerId}`);
  },

  async registerProvider(providerData) {
    return apiRequest("/api/insurance/providers", {
      method: "POST",
      body: providerData
    });
  },

  async updateProvider(providerId, updates) {
    return apiRequest(`/api/insurance/providers/${providerId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async getPatientPolicies(patientId) {
    return apiRequest(`/api/insurance/patients/${patientId}/policies`);
  },

  async getMyPolicies() {
    return apiRequest("/api/insurance/my-policies");
  },

  async registerPolicy(policyData) {
    return apiRequest("/api/insurance/policies", {
      method: "POST",
      body: policyData
    });
  },

  async getPolicy(policyId) {
    return apiRequest(`/api/insurance/policies/${policyId}`);
  },

  async updatePolicy(policyId, updates) {
    return apiRequest(`/api/insurance/policies/${policyId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async deactivatePolicy(policyId, reason) {
    return apiRequest(`/api/insurance/policies/${policyId}/deactivate`, {
      method: "POST",
      body: { reason }
    });
  },

  async verifyMembership(verificationData) {
    return apiRequest("/api/insurance/verify-membership", {
      method: "POST",
      body: verificationData
    });
  },

  async getVerificationHistory(policyId) {
    return apiRequest(
      `/api/insurance/policies/${policyId}/verification-history`
    );
  },

  async getCoverage(policyId) {
    return apiRequest(`/api/insurance/policies/${policyId}/coverage`);
  },

  async checkCoverage(coverageData) {
    return apiRequest("/api/insurance/check-coverage", {
      method: "POST",
      body: coverageData
    });
  },

  async getCoverageCategories(providerId) {
    return apiRequest(
      `/api/insurance/providers/${providerId}/coverage-categories`
    );
  },

  async getCoverageLimits(policyId) {
    return apiRequest(`/api/insurance/policies/${policyId}/limits`);
  },

  async getClaims(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/insurance/claims${query ? `?${query}` : ""}`
    );
  },

  async getClaim(claimId) {
    return apiRequest(`/api/insurance/claims/${claimId}`);
  },

  async submitClaim(claimData) {
    return apiRequest("/api/insurance/claims", {
      method: "POST",
      body: claimData
    });
  },

  async updateClaim(claimId, updates) {
    return apiRequest(`/api/insurance/claims/${claimId}`, {
      method: "PATCH",
      body: updates
    });
  },

  async reviewClaim(claimId, reviewData) {
    return apiRequest(`/api/insurance/claims/${claimId}/review`, {
      method: "POST",
      body: reviewData
    });
  },

  async approveClaim(claimId, approvalData) {
    return apiRequest(`/api/insurance/claims/${claimId}/approve`, {
      method: "POST",
      body: approvalData
    });
  },

  async rejectClaim(claimId, rejectionData) {
    return apiRequest(`/api/insurance/claims/${claimId}/reject`, {
      method: "POST",
      body: rejectionData
    });
  },

  async getClaimHistory(claimId) {
    return apiRequest(`/api/insurance/claims/${claimId}/history`);
  },

  async getPatientClaims(patientId) {
    return apiRequest(`/api/insurance/patients/${patientId}/claims`);
  },

  async getMyClaims() {
    return apiRequest("/api/insurance/my-claims");
  },

  async getInvoiceCoverage(invoiceId) {
    return apiRequest(`/api/insurance/invoices/${invoiceId}/coverage`);
  },

  async calculateInsuranceContribution(calculationData) {
    return apiRequest("/api/insurance/calculate-contribution", {
      method: "POST",
      body: calculationData
    });
  },

  async allocateInsurancePayment(paymentData) {
    return apiRequest("/api/insurance/payments/allocate", {
      method: "POST",
      body: paymentData
    });
  },

  async getInsurancePayments(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/insurance/payments${query ? `?${query}` : ""}`
    );
  },

  async getInsurancePayment(paymentId) {
    return apiRequest(`/api/insurance/payments/${paymentId}`);
  },

  async getPatientInsuranceBalance(patientId) {
    return apiRequest(
      `/api/insurance/patients/${patientId}/balance`
    );
  },

  async getInvoicePatientBalance(invoiceId) {
    return apiRequest(
      `/api/insurance/invoices/${invoiceId}/patient-balance`
    );
  },

  async getInsuranceDashboard() {
    return apiRequest("/api/insurance/dashboard");
  },

  async getInsuranceReports(params = {}) {
    const query = new URLSearchParams(params).toString();

    return apiRequest(
      `/api/insurance/reports${query ? `?${query}` : ""}`
    );
  }
};
