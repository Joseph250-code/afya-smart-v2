
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access pharmacy services.");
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

export const pharmacyService = {
  async getPharmacies(hospitalId) {
    const hospital = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${hospital}/pharmacies`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPharmacyProfile(pharmacyId) {
    const id = requireId(pharmacyId, "Pharmacy ID");

    return apiRequest(`/api/pharmacies/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getMedicationCatalogue(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/pharmacy/medications${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getMedicationDetails(medicationId) {
    const id = requireId(medicationId, "Medication ID");

    return apiRequest(`/api/pharmacy/medications/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getInventory(pharmacyId, filters = {}) {
    const id = requireId(pharmacyId, "Pharmacy ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/pharmacies/${id}/inventory${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getStockItem(stockId) {
    const id = requireId(stockId, "Stock item ID");

    return apiRequest(`/api/pharmacy/inventory/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getStockAvailability(pharmacyId, medicationId) {
    const pharmacy = requireId(pharmacyId, "Pharmacy ID");
    const medication = requireId(medicationId, "Medication ID");

    return apiRequest(
      `/api/pharmacies/${pharmacy}/inventory/${medication}/availability`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async addStock(stockData) {
    if (!stockData?.pharmacy_id || !stockData?.medication_id) {
      throw new Error("Pharmacy and medication are required.");
    }

    if (!Number.isFinite(Number(stockData.quantity)) || Number(stockData.quantity) <= 0) {
      throw new Error("A valid stock quantity is required.");
    }

    return apiRequest("/api/pharmacy/inventory", {
      method: "POST",
      body: stockData,
      token: getToken()
    });
  },

  async updateStock(stockId, stockData) {
    const id = requireId(stockId, "Stock item ID");

    return apiRequest(`/api/pharmacy/inventory/${id}`, {
      method: "PATCH",
      body: stockData,
      token: getToken()
    });
  },

  async getLowStockItems(pharmacyId) {
    const id = requireId(pharmacyId, "Pharmacy ID");

    return apiRequest(`/api/pharmacies/${id}/inventory/low-stock`, {
      method: "GET",
      token: getToken()
    });
  },

  async getExpiringStock(pharmacyId, filters = {}) {
    const id = requireId(pharmacyId, "Pharmacy ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/pharmacies/${id}/inventory/expiring${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getPrescriptions(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/pharmacy/prescriptions${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getPrescription(prescriptionId) {
    const id = requireId(prescriptionId, "Prescription ID");

    return apiRequest(`/api/pharmacy/prescriptions/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientPrescriptions(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/patients/${id}/prescriptions${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async checkPrescriptionStock(prescriptionId, pharmacyId) {
    const prescription = requireId(prescriptionId, "Prescription ID");
    const pharmacy = requireId(pharmacyId, "Pharmacy ID");

    return apiRequest(
      `/api/pharmacy/prescriptions/${prescription}/stock-check`,
      {
        method: "POST",
        body: { pharmacy_id: pharmacy },
        token: getToken()
      }
    );
  },

  async getDispensingQuote(prescriptionId, pharmacyId) {
    const prescription = requireId(prescriptionId, "Prescription ID");
    const pharmacy = requireId(pharmacyId, "Pharmacy ID");

    return apiRequest(
      `/api/pharmacy/prescriptions/${prescription}/quote`,
      {
        method: "POST",
        body: { pharmacy_id: pharmacy },
        token: getToken()
      }
    );
  },

  async dispensePrescription(prescriptionId, dispensingData) {
    const id = requireId(prescriptionId, "Prescription ID");

    if (!dispensingData?.pharmacy_id) {
      throw new Error("Pharmacy ID is required.");
    }

    if (!dispensingData?.items || !Array.isArray(dispensingData.items)) {
      throw new Error("Prescription dispensing items are required.");
    }

    return apiRequest(`/api/pharmacy/prescriptions/${id}/dispense`, {
      method: "POST",
      body: dispensingData,
      token: getToken()
    });
  },

  async getDispensingHistory(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/pharmacy/dispensing${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDispensingDetails(dispensingId) {
    const id = requireId(dispensingId, "Dispensing ID");

    return apiRequest(`/api/pharmacy/dispensing/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getDashboardSummary(pharmacyId) {
    const id = requireId(pharmacyId, "Pharmacy ID");

    return apiRequest(`/api/pharmacies/${id}/dashboard`, {
      method: "GET",
      token: getToken()
    });
  }
};
