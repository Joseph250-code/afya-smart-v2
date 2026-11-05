
import { apiRequest } from "./api.js";
import { authService } from "./authService.js";

const getToken = () => {
  const token = authService.getAccessToken();

  if (!token) {
    throw new Error("You must log in to access nursing services.");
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

const requireObject = (value, fieldName) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${fieldName} must be valid information.`);
  }

  return value;
};

export const nurseService = {
  async getDashboard() {
    return apiRequest("/api/nursing/dashboard", {
      method: "GET",
      token: getToken()
    });
  },

  async getAssignedPatients(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getAssignedPatient(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/nursing/patients/${id}`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientClinicalSummary(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/nursing/patients/${id}/clinical-summary`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientMedicalHistory(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/nursing/patients/${id}/medical-history`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientAllergies(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/nursing/patients/${id}/allergies`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientMedications(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/nursing/patients/${id}/medications`, {
      method: "GET",
      token: getToken()
    });
  },

  async getPatientObservations(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients/${id}/observations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async recordObservation(patientId, observationData) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(observationData, "Observation");

    return apiRequest(`/api/nursing/patients/${id}/observations`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async updateObservation(patientId, observationId, observationData) {
    const patient = requireId(patientId, "Patient ID");
    const observation = requireId(observationId, "Observation ID");
    const data = requireObject(observationData, "Observation");

    return apiRequest(
      `/api/nursing/patients/${patient}/observations/${observation}`,
      {
        method: "PATCH",
        body: data,
        token: getToken()
      }
    );
  },

  async getVitalSigns(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients/${id}/vital-signs${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async recordVitalSigns(patientId, vitalSigns) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(vitalSigns, "Vital signs");

    return apiRequest(`/api/nursing/patients/${id}/vital-signs`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async updateVitalSigns(patientId, observationId, vitalSigns) {
    const patient = requireId(patientId, "Patient ID");
    const observation = requireId(observationId, "Observation ID");
    const data = requireObject(vitalSigns, "Vital signs");

    return apiRequest(
      `/api/nursing/patients/${patient}/vital-signs/${observation}`,
      {
        method: "PATCH",
        body: data,
        token: getToken()
      }
    );
  },

  async getNursingNotes(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients/${id}/notes${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createNursingNote(patientId, noteData) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(noteData, "Nursing note");

    if (!data.note?.trim()) {
      throw new Error("A nursing note is required.");
    }

    return apiRequest(`/api/nursing/patients/${id}/notes`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async updateNursingNote(patientId, noteId, noteData) {
    const patient = requireId(patientId, "Patient ID");
    const note = requireId(noteId, "Note ID");
    const data = requireObject(noteData, "Nursing note");

    return apiRequest(
      `/api/nursing/patients/${patient}/notes/${note}`,
      {
        method: "PATCH",
        body: data,
        token: getToken()
      }
    );
  },

  async getMedicationAdministrationSchedule(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients/${id}/medication-schedule${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getMedicationAdministrationRecords(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients/${id}/medication-administrations${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async administerMedication(patientId, medicationData) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(medicationData, "Medication administration");

    if (!data.prescription_item_id) {
      throw new Error("Prescription item ID is required.");
    }

    if (!data.dose) {
      throw new Error("The administered dose is required.");
    }

    return apiRequest(
      `/api/nursing/patients/${id}/medication-administrations`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async recordMedicationNotGiven(patientId, medicationData) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(medicationData, "Medication record");

    if (!data.prescription_item_id) {
      throw new Error("Prescription item ID is required.");
    }

    if (!data.reason?.trim()) {
      throw new Error("A reason must be provided when medication is not given.");
    }

    return apiRequest(
      `/api/nursing/patients/${id}/medication-administrations/not-given`,
      {
        method: "POST",
        body: data,
        token: getToken()
      }
    );
  },

  async getMedicationAdministration(patientId, administrationId) {
    const patient = requireId(patientId, "Patient ID");
    const administration = requireId(administrationId, "Administration ID");

    return apiRequest(
      `/api/nursing/patients/${patient}/medication-administrations/${administration}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getDoctorInstructions(patientId, filters = {}) {
    const id = requireId(patientId, "Patient ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/patients/${id}/doctor-instructions${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async acknowledgeDoctorInstruction(patientId, instructionId) {
    const patient = requireId(patientId, "Patient ID");
    const instruction = requireId(instructionId, "Instruction ID");

    return apiRequest(
      `/api/nursing/patients/${patient}/doctor-instructions/${instruction}/acknowledge`,
      {
        method: "POST",
        token: getToken()
      }
    );
  },

  async getNursingTasks(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/tasks${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async updateNursingTask(taskId, taskData) {
    const id = requireId(taskId, "Task ID");
    const data = requireObject(taskData, "Task information");

    return apiRequest(`/api/nursing/tasks/${id}`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async getWardPatients(wardId, filters = {}) {
    const id = requireId(wardId, "Ward ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/wards/${id}/patients${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async getWardRounds(wardId, filters = {}) {
    const id = requireId(wardId, "Ward ID");
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/wards/${id}/rounds${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createWardRound(wardId, roundData) {
    const id = requireId(wardId, "Ward ID");
    const data = requireObject(roundData, "Ward round");

    return apiRequest(`/api/nursing/wards/${id}/rounds`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getHandoverRecords(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/handovers${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  },

  async createHandover(handoverData) {
    const data = requireObject(handoverData, "Handover information");

    if (!data.summary?.trim()) {
      throw new Error("A handover summary is required.");
    }

    return apiRequest("/api/nursing/handovers", {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getPatientCarePlan(patientId) {
    const id = requireId(patientId, "Patient ID");

    return apiRequest(`/api/nursing/patients/${id}/care-plan`, {
      method: "GET",
      token: getToken()
    });
  },

  async updatePatientCarePlan(patientId, carePlanData) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(carePlanData, "Care plan");

    return apiRequest(`/api/nursing/patients/${id}/care-plan`, {
      method: "PATCH",
      body: data,
      token: getToken()
    });
  },

  async reportPatientIncident(patientId, incidentData) {
    const id = requireId(patientId, "Patient ID");
    const data = requireObject(incidentData, "Incident report");

    if (!data.description?.trim()) {
      throw new Error("An incident description is required.");
    }

    return apiRequest(`/api/nursing/patients/${id}/incidents`, {
      method: "POST",
      body: data,
      token: getToken()
    });
  },

  async getNursingAlerts(filters = {}) {
    const query = buildQuery(filters);

    return apiRequest(
      `/api/nursing/alerts${query ? `?${query}` : ""}`,
      {
        method: "GET",
        token: getToken()
      }
    );
  }
};
