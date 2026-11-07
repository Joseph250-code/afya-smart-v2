
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access hospital information.");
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

export const hospitalService = {
  async getHospitals(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getHospital(hospitalId) {
    const id = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getMyHospital() {
    return apiRequest("/api/hospitals/me", {
      method: "GET",
      token: getToken()
    });
  },

  async registerHospital(hospitalData) {
    if (!hospitalData || typeof hospitalData !== "object") {
      throw new Error("Valid hospital information is required.");
    }

    return apiRequest("/api/hospitals/register", {
      method: "POST",
      body: hospitalData,
      token: getToken()
    });
  },

  async updateHospital(hospitalId, hospitalData) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!hospitalData || typeof hospitalData !== "object") {
      throw new Error("Hospital information is required.");
    }

    return apiRequest(`/api/hospitals/${id}`, {
      method: "PUT",
      body: hospitalData,
      token: getToken()
    });
  },

  async updateHospitalStatus(hospitalId, status) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!status) {
      throw new Error("Hospital status is required.");
    }

    return apiRequest(`/api/hospitals/${id}/status`, {
      method: "PATCH",
      body: { status },
      token: getToken()
    });
  },

  async getHospitalSettings(hospitalId) {
    const id = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${id}/settings`, {
      method: "GET",
      token: getToken()
    });
  },

  async updateHospitalSettings(hospitalId, settings) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!settings || typeof settings !== "object") {
      throw new Error("Valid hospital settings are required.");
    }

    return apiRequest(`/api/hospitals/${id}/settings`, {
      method: "PUT",
      body: settings,
      token: getToken()
    });
  },

  async getBranches(hospitalId) {
    const id = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${id}/branches`, {
      method: "GET",
      token: getToken()
    });
  },

  async getBranch(hospitalId, branchId) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const branch = requireId(branchId, "Branch ID");

    return apiRequest(`/api/hospitals/${hospital}/branches/${branch}`, {
      method: "GET",
      token: getToken()
    });
  },

  async createBranch(hospitalId, branchData) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!branchData || typeof branchData !== "object") {
      throw new Error("Branch information is required.");
    }

    return apiRequest(`/api/hospitals/${id}/branches`, {
      method: "POST",
      body: branchData,
      token: getToken()
    });
  },

  async updateBranch(hospitalId, branchId, branchData) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const branch = requireId(branchId, "Branch ID");

    return apiRequest(`/api/hospitals/${hospital}/branches/${branch}`, {
      method: "PUT",
      body: branchData,
      token: getToken()
    });
  },

  async updateBranchStatus(hospitalId, branchId, status) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const branch = requireId(branchId, "Branch ID");

    return apiRequest(
      `/api/hospitals/${hospital}/branches/${branch}/status`,
      {
        method: "PATCH",
        body: { status },
        token: getToken()
      }
    );
  },

  async getDepartments(hospitalId, filters = {}) {
    const id = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${id}/departments${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDepartment(hospitalId, departmentId) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const department = requireId(departmentId, "Department ID");

    return apiRequest(
      `/api/hospitals/${hospital}/departments/${department}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createDepartment(hospitalId, departmentData) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!departmentData || typeof departmentData !== "object") {
      throw new Error("Department information is required.");
    }

    return apiRequest(`/api/hospitals/${id}/departments`, {
      method: "POST",
      body: departmentData,
      token: getToken()
    });
  },

  async updateDepartment(hospitalId, departmentId, departmentData) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const department = requireId(departmentId, "Department ID");

    return apiRequest(
      `/api/hospitals/${hospital}/departments/${department}`,
      {
        method: "PUT",
        body: departmentData,
        token: getToken()
      }
    );
  },

  async deleteDepartment(hospitalId, departmentId) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const department = requireId(departmentId, "Department ID");

    return apiRequest(
      `/api/hospitals/${hospital}/departments/${department}`,
      {
        method: "DELETE",
        token: getToken()
      }
    );
  },

  async getServices(hospitalId, filters = {}) {
    const id = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${id}/services${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getService(hospitalId, serviceId) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const service = requireId(serviceId, "Service ID");

    return apiRequest(
      `/api/hospitals/${hospital}/services/${service}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createService(hospitalId, serviceData) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!serviceData || typeof serviceData !== "object") {
      throw new Error("Service information is required.");
    }

    return apiRequest(`/api/hospitals/${id}/services`, {
      method: "POST",
      body: serviceData,
      token: getToken()
    });
  },

  async updateService(hospitalId, serviceId, serviceData) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const service = requireId(serviceId, "Service ID");

    return apiRequest(
      `/api/hospitals/${hospital}/services/${service}`,
      {
        method: "PUT",
        body: serviceData,
        token: getToken()
      }
    );
  },

  async updateServiceStatus(hospitalId, serviceId, status) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const service = requireId(serviceId, "Service ID");

    return apiRequest(
      `/api/hospitals/${hospital}/services/${service}/status`,
      {
        method: "PATCH",
        body: { status },
        token: getToken()
      }
    );
  },

  async getOperatingHours(hospitalId, branchId = null) {
    const id = requireId(hospitalId, "Hospital ID");
    const query = buildQuery({ branch_id: branchId });

    return apiRequest(
      `/api/hospitals/${id}/operating-hours${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateOperatingHours(hospitalId, operatingHours, branchId = null) {
    const id = requireId(hospitalId, "Hospital ID");

    if (!Array.isArray(operatingHours)) {
      throw new Error("Operating hours must be provided as a list.");
    }

    return apiRequest(`/api/hospitals/${id}/operating-hours`, {
      method: "PUT",
      body: {
        branch_id: branchId,
        operating_hours: operatingHours
      },
      token: getToken()
    });
  },

  async getHospitalStaff(hospitalId, filters = {}) {
    const id = requireId(hospitalId, "Hospital ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/hospitals/${id}/staff${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getPendingStaffApprovals(hospitalId) {
    const id = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${id}/staff/pending`, {
      method: "GET",
      token: getToken()
    });
  },

  async approveStaff(hospitalId, staffId, approvalData = {}) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const staff = requireId(staffId, "Staff ID");

    return apiRequest(
      `/api/hospitals/${hospital}/staff/${staff}/approve`,
      {
        method: "POST",
        body: approvalData,
        token: getToken()
      }
    );
  },

  async rejectStaff(hospitalId, staffId, rejectionReason) {
    const hospital = requireId(hospitalId, "Hospital ID");
    const staff = requireId(staffId, "Staff ID");

    if (!rejectionReason?.trim()) {
      throw new Error("A rejection reason is required.");
    }

    return apiRequest(
      `/api/hospitals/${hospital}/staff/${staff}/reject`,
      {
        method: "POST",
        body: { reason: rejectionReason.trim() },
        token: getToken()
      }
    );
  },

  async getHospitalAdministrators(hospitalId) {
    const id = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${id}/administrators`, {
      method: "GET",
      token: getToken()
    });
  },

  async getHospitalDashboard(hospitalId) {
    const id = requireId(hospitalId, "Hospital ID");

    return apiRequest(`/api/hospitals/${id}/dashboard`, {
      method: "GET",
      token: getToken()
    });
  }
};
