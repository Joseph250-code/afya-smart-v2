
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

/*
 * Handles the different response formats returned by the backend.
 * For example:
 * { medical_records: [...], count: 20 }
 * { patients: [...] }
 * { appointments: [...] }
 * { data: [...] }
 */
function getRows(response) {
  if (Array.isArray(response)) return response;

  const possibleRows = [
    "medical_records",
    "appointments",
    "patients",
    "doctors",
    "prescriptions",
    "prescription_items",
    "requests",
    "results",
    "items",
    "data"
  ];

  for (const key of possibleRows) {
    if (Array.isArray(response?.[key])) {
      return response[key];
    }
  }

  return [];
}

function formatDate(value) {
  if (!value) return "Not specified";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString();
}

function Field({ label, children }) {
  return (
    <label className="module-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function ModuleState({ loading, error, empty, onRetry }) {
  if (loading) {
    return <div className="module-state">Loading records...</div>;
  }

  if (error) {
    return (
      <div className="module-state module-error">
        <p>{error}</p>
        <button
          type="button"
          className="secondary-button"
          onClick={onRetry}
        >
          Try again
        </button>
      </div>
    );
  }

  if (empty) {
    return <div className="module-state">No records found.</div>;
  }

  return null;
}

function DataTable({ columns, rows, emptyMessage }) {
  if (!rows.length) {
    return <div className="module-state">{emptyMessage}</div>;
  }

  return (
    <div className="module-table-wrapper">
      <table className="module-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id || row.uuid || index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render
                    ? column.render(row)
                    : row[column.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ModuleHeader({ title, description, action, onAction }) {
  return (
    <div className="dashboard-page-heading module-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>

      {action && (
        <button
          type="button"
          className="primary-button"
          onClick={onAction}
        >
          {action}
        </button>
      )}
    </div>
  );
}

function FormActions({ onCancel, submitting, submitLabel }) {
  return (
    <div className="module-form-actions">
      <button
        type="button"
        className="secondary-button"
        onClick={onCancel}
        disabled={submitting}
      >
        Cancel
      </button>

      <button
        type="submit"
        className="primary-button"
        disabled={submitting}
      >
        {submitting ? "Saving..." : submitLabel}
      </button>
    </div>
  );
}

/* APPOINTMENTS MODULE */

export function AppointmentsModule() {
  const { role } = useAuth();

  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    doctor_id: "",
    appointment_date: "",
    reason: "",
    priority: "normal"
  });

  const canCreate = [
    "patient",
    "doctor",
    "nurse",
    "receptionist",
    "hospital_admin"
  ].includes(role);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/appointments");
      setAppointments(getRows(response));
    } catch (err) {
      setError(err.message || "Unable to load appointments.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFormOptions = useCallback(async () => {
    try {
      const [patientResponse, doctorResponse] = await Promise.all([
        apiRequest("/api/patients"),
        apiRequest("/api/doctors")
      ]);

      setPatients(getRows(patientResponse));
      setDoctors(getRows(doctorResponse));
    } catch {
      setPatients([]);
      setDoctors([]);
    }
  }, []);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  useEffect(() => {
    if (formOpen) loadFormOptions();
  }, [formOpen, loadFormOptions]);

  const updateForm = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const submitAppointment = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.appointment_date || !form.reason.trim()) {
      setFormError("Appointment date and reason are required.");
      return;
    }

    if (role !== "patient" && !form.patient_id) {
      setFormError("Select a patient.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        appointment_date: new Date(
          form.appointment_date
        ).toISOString(),
        reason: form.reason.trim(),
        priority: form.priority
      };

      if (form.patient_id) {
        payload.patient_id = form.patient_id;
      }

      if (form.doctor_id) {
        payload.doctor_id = form.doctor_id;
      }

      await apiRequest("/api/appointments", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setForm({
        patient_id: "",
        doctor_id: "",
        appointment_date: "",
        reason: "",
        priority: "normal"
      });

      setFormOpen(false);
      await loadAppointments();
    } catch (err) {
      setFormError(
        err.message || "Unable to create appointment."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="module-page">
      <ModuleHeader
        title="Appointments"
        description="Schedule and manage patient appointments."
        action={canCreate ? "New appointment" : null}
        onAction={() => setFormOpen((value) => !value)}
      />

      {formOpen && (
        <form
          className="module-form"
          onSubmit={submitAppointment}
        >
          <h2>Book an appointment</h2>

          {role !== "patient" && (
            <Field label="Patient">
              <select
                name="patient_id"
                value={form.patient_id}
                onChange={updateForm}
                required
              >
                <option value="">Select patient</option>

                {patients.map((patient) => (
                  <option
                    key={patient.id || patient.profile_id}
                    value={patient.id || patient.profile_id}
                  >
                    {patient.full_name ||
                      patient.name ||
                      patient.email}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Preferred doctor">
            <select
              name="doctor_id"
              value={form.doctor_id}
              onChange={updateForm}
            >
              <option value="">No preference</option>

              {doctors.map((doctor) => (
                <option
                  key={doctor.id || doctor.profile_id}
                  value={doctor.id || doctor.profile_id}
                >
                  {doctor.full_name ||
                    doctor.name ||
                    doctor.email}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Appointment date and time">
            <input
              type="datetime-local"
              name="appointment_date"
              value={form.appointment_date}
              onChange={updateForm}
              required
              min={new Date().toISOString().slice(0, 16)}
            />
          </Field>

          <Field label="Reason for appointment">
            <textarea
              name="reason"
              value={form.reason}
              onChange={updateForm}
              rows="3"
              placeholder="Describe the reason for the visit"
              required
            />
          </Field>

          <Field label="Priority">
            <select
              name="priority"
              value={form.priority}
              onChange={updateForm}
            >
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
            </select>
          </Field>

          {formError && (
            <p className="form-error">{formError}</p>
          )}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            submitLabel="Create appointment"
          />
        </form>
      )}

      <div className="module-panel">
        <div className="module-panel-heading">
          <h2>Appointment records</h2>

          <button
            type="button"
            className="secondary-button"
            onClick={loadAppointments}
          >
            Refresh
          </button>
        </div>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadAppointments}
          />
        ) : (
          <DataTable
            rows={appointments}
            emptyMessage="No appointments have been recorded."
            columns={[
              {
                key: "patient_name",
                label: "Patient",
                render: (row) =>
                  row.patient?.full_name ||
                  row.patient_name ||
                  row.patient_id ||
                  "—"
              },
              {
                key: "doctor_name",
                label: "Doctor",
                render: (row) =>
                  row.doctor?.full_name ||
                  row.doctor_name ||
                  row.doctor_id ||
                  "Unassigned"
              },
              {
                key: "appointment_date",
                label: "Date",
                render: (row) =>
                  formatDate(
                    row.appointment_date || row.scheduled_at
                  )
              },
              {
                key: "reason",
                label: "Reason"
              },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <span className="status-pill">
                    {(row.status || "pending").replaceAll(
                      "_",
                      " "
                    )}
                  </span>
                )
              }
            ]}
          />
        )}
      </div>
    </section>
  );
}

/* PATIENTS MODULE */

export function PatientsModule() {
  const { role } = useAuth();

  const [patients, setPatients] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    date_of_birth: "",
    gender: "",
    emergency_contact_name: "",
    emergency_contact_phone: ""
  });

  const canCreate = [
    "receptionist",
    "nurse",
    "doctor",
    "hospital_admin"
  ].includes(role);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest("/api/patients");
      setPatients(getRows(response));
    } catch (err) {
      setError(err.message || "Unable to load patients.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const updateForm = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const submitPatient = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.full_name.trim() || !form.phone.trim()) {
      setFormError(
        "Patient name and phone number are required."
      );
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        ...form,
        full_name: form.full_name.trim(),
        phone: form.phone.trim(),
        emergency_contacts: form.emergency_contact_name
          ? [
              {
                name: form.emergency_contact_name.trim(),
                phone: form.emergency_contact_phone.trim(),
                relationship: "Emergency contact"
              }
            ]
          : []
      };

      delete payload.emergency_contact_name;
      delete payload.emergency_contact_phone;

      await apiRequest("/api/patients", {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setForm({
        full_name: "",
        email: "",
        phone: "",
        date_of_birth: "",
        gender: "",
        emergency_contact_name: "",
        emergency_contact_phone: ""
      });

      setFormOpen(false);
      await loadPatients();
    } catch (err) {
      setFormError(
        err.message || "Unable to register patient."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="module-page">
      <ModuleHeader
        title="Patient management"
        description="Register patients and maintain hospital patient records."
        action={canCreate ? "Register patient" : null}
        onAction={() => setFormOpen((value) => !value)}
      />

      {formOpen && (
        <form
          className="module-form"
          onSubmit={submitPatient}
        >
          <h2>Register a patient</h2>

          <div className="module-form-grid">
            <Field label="Full name">
              <input
                name="full_name"
                value={form.full_name}
                onChange={updateForm}
                required
              />
            </Field>

            <Field label="Email address">
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={updateForm}
              />
            </Field>

            <Field label="Phone number">
              <input
                type="tel"
                name="phone"
                value={form.phone}
                onChange={updateForm}
                required
              />
            </Field>

            <Field label="Date of birth">
              <input
                type="date"
                name="date_of_birth"
                value={form.date_of_birth}
                onChange={updateForm}
              />
            </Field>

            <Field label="Gender">
              <select
                name="gender"
                value={form.gender}
                onChange={updateForm}
              >
                <option value="">Select gender</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">
                  Prefer not to say
                </option>
              </select>
            </Field>
          </div>

          <h3>Emergency contact</h3>

          <div className="module-form-grid">
            <Field label="Contact name">
              <input
                name="emergency_contact_name"
                value={form.emergency_contact_name}
                onChange={updateForm}
              />
            </Field>

            <Field label="Contact phone">
              <input
                type="tel"
                name="emergency_contact_phone"
                value={form.emergency_contact_phone}
                onChange={updateForm}
              />
            </Field>
          </div>

          {formError && (
            <p className="form-error">{formError}</p>
          )}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            submitLabel="Register patient"
          />
        </form>
      )}

      <div className="module-panel">
        <div className="module-panel-heading">
          <h2>Registered patients</h2>

          <button
            type="button"
            className="secondary-button"
            onClick={loadPatients}
          >
            Refresh
          </button>
        </div>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadPatients}
          />
        ) : (
          <DataTable
            rows={patients}
            emptyMessage="No patients have been registered."
            columns={[
              {
                key: "full_name",
                label: "Patient",
                render: (row) =>
                  row.full_name || row.name || "—"
              },
              {
                key: "phone",
                label: "Phone"
              },
              {
                key: "email",
                label: "Email"
              },
              {
                key: "date_of_birth",
                label: "Date of birth",
                render: (row) => row.date_of_birth || "—"
              },
              {
                key: "account_status",
                label: "Account status",
                render: (row) =>
                  row.account_status || row.status || "Active"
              }
            ]}
          />
        )}
      </div>
    </section>
  );
}

/* MEDICAL RECORDS MODULE */

export function MedicalRecordsModule() {
  const { role } = useAuth();

  const [records, setRecords] = useState([]);
  const [patients, setPatients] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    appointment_id: "",
    diagnosis: "",
    symptoms: "",
    treatment: "",
    notes: ""
  });

  const canCreate = [
    "doctor",
    "nurse",
    "hospital_admin"
  ].includes(role);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(
        "/api/medical-records"
      );

      setRecords(getRows(response));
    } catch (err) {
      setError(
        err.message || "Unable to load medical records."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      const response = await apiRequest("/api/patients");
      setPatients(getRows(response));
    } catch {
      setPatients([]);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  useEffect(() => {
    if (formOpen) loadPatients();
  }, [formOpen, loadPatients]);

  const updateForm = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const submitRecord = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.patient_id || !form.diagnosis.trim()) {
      setFormError(
        "Select a patient and enter a diagnosis."
      );
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest("/api/medical-records", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          diagnosis: form.diagnosis.trim(),
          symptoms: form.symptoms.trim(),
          treatment: form.treatment.trim(),
          notes: form.notes.trim()
        })
      });

      setForm({
        patient_id: "",
        appointment_id: "",
        diagnosis: "",
        symptoms: "",
        treatment: "",
        notes: ""
      });

      setFormOpen(false);
      await loadRecords();
    } catch (err) {
      setFormError(
        err.message || "Unable to save medical record."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="module-page">
      <ModuleHeader
        title="Medical records"
        description="Document consultations, diagnoses and treatment plans."
        action={canCreate ? "New medical record" : null}
        onAction={() => setFormOpen((value) => !value)}
      />

      {formOpen && (
        <form
          className="module-form"
          onSubmit={submitRecord}
        >
          <h2>Record a consultation</h2>

          <Field label="Patient">
            <select
              name="patient_id"
              value={form.patient_id}
              onChange={updateForm}
              required
            >
              <option value="">Select patient</option>

              {patients.map((patient) => (
                <option
                  key={patient.id || patient.profile_id}
                  value={patient.id || patient.profile_id}
                >
                  {patient.full_name ||
                    patient.name ||
                    patient.email}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Appointment ID (optional)">
            <input
              name="appointment_id"
              value={form.appointment_id}
              onChange={updateForm}
              placeholder="Link this record to an appointment"
            />
          </Field>

          <Field label="Diagnosis">
            <textarea
              name="diagnosis"
              value={form.diagnosis}
              onChange={updateForm}
              rows="3"
              required
            />
          </Field>

          <Field label="Symptoms and clinical findings">
            <textarea
              name="symptoms"
              value={form.symptoms}
              onChange={updateForm}
              rows="3"
            />
          </Field>

          <Field label="Treatment plan">
            <textarea
              name="treatment"
              value={form.treatment}
              onChange={updateForm}
              rows="3"
            />
          </Field>

          <Field label="Additional clinical notes">
            <textarea
              name="notes"
              value={form.notes}
              onChange={updateForm}
              rows="3"
            />
          </Field>

          {formError && (
            <p className="form-error">{formError}</p>
          )}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            submitLabel="Save medical record"
          />
        </form>
      )}

      <div className="module-panel">
        <div className="module-panel-heading">
          <h2>Medical record history</h2>

          <button
            type="button"
            className="secondary-button"
            onClick={loadRecords}
          >
            Refresh
          </button>
        </div>

        {loading || error ? (
          <ModuleState
            loading={loading}
            error={error}
            onRetry={loadRecords}
          />
        ) : (
          <DataTable
            rows={records}
            emptyMessage="No medical records are available."
            columns={[
              {
                key: "patient_name",
                label: "Patient",
                render: (row) =>
                  row.patient?.full_name ||
                  row.patient_name ||
                  row.patient_id ||
                  "—"
              },
              {
                key: "diagnosis",
                label: "Diagnosis"
              },
              {
                key: "treatment",
                label: "Treatment"
              },
              {
                key: "created_at",
                label: "Recorded",
                render: (row) =>
                  formatDate(row.created_at)
              },
              {
                key: "doctor_name",
                label: "Recorded by",
                render: (row) =>
                  row.doctor?.full_name ||
                  row.doctor_name ||
                  row.recorded_by ||
                  "—"
              }
            ]}
          />
        )}
      </div>
    </section>
  );
}
