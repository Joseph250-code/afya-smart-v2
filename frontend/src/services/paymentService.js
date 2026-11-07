
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access payment services.");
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

export const paymentService = {
  async getInvoices(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/payments/invoices${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getInvoice(invoiceId) {
    const id = requireId(invoiceId, "Invoice ID");

    return apiRequest(`/api/payments/invoices/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientInvoices(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${id}/invoices${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getInvoiceBreakdown(invoiceId) {
    const id = requireId(invoiceId, "Invoice ID");

    return apiRequest(`/api/payments/invoices/${id}/breakdown`, {
      method: "GET",
      token: getToken()
    });
  },

  async createInvoice(invoiceData) {
    if (!invoiceData?.patient_id || !Array.isArray(invoiceData?.items) || invoiceData.items.length === 0) {
      throw new Error("Patient information and invoice items are required.");
    }

    return apiRequest("/api/payments/invoices", {
      method: "POST",
      body: invoiceData,
      token: getToken()
    });
  },

  async initiateMpesaStkPush(paymentData) {
    if (!paymentData?.invoice_id) {
      throw new Error("Invoice ID is required.");
    }

    if (!paymentData?.phone_number) {
      throw new Error("M-Pesa phone number is required.");
    }

    if (!/^(?:2547|2541)\d{8}$/.test(paymentData.phone_number)) {
      throw new Error("Enter a valid Kenyan M-Pesa phone number in 254 format.");
    }

    return apiRequest("/api/payments/mpesa/stk-push", {
      method: "POST",
      body: {
        invoice_id: paymentData.invoice_id,
        phone_number: paymentData.phone_number
      },
      token: getToken()
    });
  },

  async getMpesaPaymentStatus(checkoutRequestId) {
    const id = requireId(checkoutRequestId, "M-Pesa checkout request ID");

    return apiRequest(`/api/payments/mpesa/status/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPaymentStatus(paymentId) {
    const id = requireId(paymentId, "Payment ID");

    return apiRequest(`/api/payments/${id}/status`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPaymentHistory(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/payments/history${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async requestCashPayment(invoiceId) {
    const id = requireId(invoiceId, "Invoice ID");

    return apiRequest(`/api/payments/invoices/${id}/cash`, {
      method: "POST",
      token: getToken()
    });
  },

  async getCashPaymentStatus(invoiceId) {
    const id = requireId(invoiceId, "Invoice ID");

    return apiRequest(`/api/payments/invoices/${id}/cash/status`, {
      method: "GET",
      token: getToken()
    });
  },

  async getReceipt(paymentId) {
    const id = requireId(paymentId, "Payment ID");

    return apiRequest(`/api/payments/${id}/receipt`, {
      method: "GET",
      token: getToken()
    });
  },

  async downloadReceipt(paymentId) {
    const id = requireId(paymentId, "Payment ID");
    const token = getToken();

    const response = await fetch(
      `${import.meta.env.VITE_API_BASE_URL || "http://localhost:5000"}/api/payments/${id}/receipt/download`,
      {
        method: "GET",
        headers: {
          Accept: "application/pdf",
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      throw new Error("Unable to download the payment receipt.");
    }

    const receiptBlob = await response.blob();
    const receiptUrl = URL.createObjectURL(receiptBlob);
    const link = document.createElement("a");

    link.href = receiptUrl;
    link.download = `afya-smart-receipt-${id}.pdf`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(receiptUrl);

    return true;
  },

  async getTransaction(transactionId) {
    const id = requireId(transactionId, "Transaction ID");

    return apiRequest(`/api/payments/transactions/${id}`, {
      method: "GET",
      token: getToken()
    });
  }
};
