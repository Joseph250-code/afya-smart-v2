import {
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";

import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

/* =========================================================
   API ENDPOINTS
========================================================= */

const ENDPOINTS = {
  prescriptions: "/api/prescriptions/",
  medicalRecords: "/api/medical-records",

  pharmacyMedicines: "/api/pharmacy/medicines",
  pharmacyCreateMedicine: "/api/pharmacy/medicines",
  pharmacySuppliers: "/api/pharmacy/suppliers",
  pharmacyStock: "/api/pharmacy/stock",
  pharmacyReceiveStock: "/api/pharmacy/stock/receive",
  pharmacyBatches: "/api/pharmacy/stock/batches",
  pharmacyMovements: "/api/pharmacy/stock/movements",
  pharmacyLowStock: "/api/pharmacy/alerts/low-stock",
  pharmacyExpiring: "/api/pharmacy/alerts/expiring",
  pharmacyExpired: "/api/pharmacy/alerts/expired",

  laboratoryRequests: "/api/laboratory/requests",
  laboratoryResults: "/api/laboratory/results",

  invoices: "/api/billing/invoices",
  myInvoices: "/api/billing/invoices/mine",
  outstanding: "/api/billing/outstanding",

  patients: "/api/patients/",
  payments: "/api/payments/history",
  myPayments: "/api/payments/mine",
  paymentCreate: "/api/payments/"
};

/* =========================================================
   SHARED HELPERS
========================================================= */

function normalizedStatus(value) {
  return String(value || "pending")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function statusLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, character =>
      character.toUpperCase()
    );
}

function getError(error, fallback) {
  return (
    error?.response?.data?.error ||
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

function getRows(response, preferredKeys = []) {
  if (Array.isArray(response)) {
    return response;
  }

  const keys = [
    ...preferredKeys,
    "data",
    "items",
    "results",
    "records",
    "requests",
    "prescriptions",
    "invoices",
    "payments",
    "medicines",
    "stock",
    "batches",
    "movements",
    "suppliers"
  ];

  for (const key of keys) {
    if (Array.isArray(response?.[key])) {
      return response[key];
    }
  }

  const nested = response?.data;

  if (Array.isArray(nested)) {
    return nested;
  }

  if (nested && typeof nested === "object") {
    for (const key of keys) {
      if (Array.isArray(nested[key])) {
        return nested[key];
      }
    }

    if (Array.isArray(nested.data)) {
      return nested.data;
    }
  }

  return [];
}

function patientLabel(record) {
  return (
    record?.patient?.profile?.full_name ||
    record?.patient?.full_name ||
    record?.patient_name ||
    record?.full_name ||
    record?.patient?.name ||
    record?.profile?.full_name ||
    "Patient"
  );
}

function dateLabel(value) {
  if (!value) return "Not specified";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("en-KE", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function currencyLabel(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "KES 0.00";
  }

  return `KES ${amount.toLocaleString("en-KE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function localDate() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

/*
 * Always calculate the outstanding amount from the
 * available invoice fields when the API does not provide it.
 */
function invoiceBalance(invoice) {
  const explicitBalance =
    invoice?.balance_due ??
    invoice?.balance ??
    invoice?.outstanding_balance ??
    invoice?.remaining_balance;

  if (
    explicitBalance !== undefined &&
    explicitBalance !== null &&
    explicitBalance !== ""
  ) {
    const amount = Number(explicitBalance);
    return Number.isFinite(amount) ? Math.max(0, amount) : 0;
  }

  const total = Number(
    invoice?.total_amount ??
    invoice?.total ??
    invoice?.amount ??
    0
  );

  const paid = Number(
    invoice?.amount_paid ??
    invoice?.paid_amount ??
    0
  );

  return Math.max(
    0,
    (Number.isFinite(total) ? total : 0) -
    (Number.isFinite(paid) ? paid : 0)
  );
}

function invoiceTotal(invoice) {
  return Number(
    invoice?.total_amount ??
    invoice?.total ??
    invoice?.amount ??
    0
  );
}

function invoicePaid(invoice) {
  return Number(
    invoice?.amount_paid ??
    invoice?.paid_amount ??
    0
  );
}

function emptyMedicine() {
  return {
    medicine_name: "",
    strength: "",
    dosage: "",
    route: "oral",
    frequency: "",
    duration_days: "1",
    quantity: "1",
    instructions: ""
  };
}

/* =========================================================
   REMOTE LIST HOOK
========================================================= */

function useRemoteList(endpoint, preferredKeys = []) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(endpoint);
      setData(getRows(response, preferredKeys));
    } catch (err) {
      setError(getError(err, "Unable to load records."));
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    data,
    loading,
    error,
    load,
    setData
  };
}

/* =========================================================
   SHARED UI COMPONENTS
========================================================= */

function Panel({
  title,
  action,
  onAction,
  children
}) {
  return (
    <section className="module-panel">
      <div className="module-panel-header">
        <h2>{title}</h2>

        {action && (
          <button
            type="button"
            className="secondary-button"
            onClick={onAction}
          >
            {action}
          </button>
        )}
      </div>

      <div className="module-panel-content">
        {children}
      </div>
    </section>
  );
}

function Header({
  title,
  description,
  action,
  onAction
}) {
  return (
    <div className="module-header">
      <div>
        <h1>{title}</h1>

        {description && (
          <p>{description}</p>
        )}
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

function Field({ label, children }) {
  return (
    <label className="module-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function FormActions({
  onCancel,
  submitting,
  label
}) {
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
        {submitting ? "Saving..." : label}
      </button>
    </div>
  );
}

function StatusPill({ value }) {
  const normalized = normalizedStatus(value);

  const colorClass = [
    "completed",
    "approved",
    "paid",
    "finalized",
    "issued",
    "dispensed",
    "reviewed"
  ].includes(normalized)
    ? "status-success"
    : [
        "cancelled",
        "rejected",
        "failed",
        "expired",
        "overdue"
      ].includes(normalized)
      ? "status-danger"
      : [
          "pending",
          "draft",
          "processing",
          "in_progress",
          "partially_paid"
        ].includes(normalized)
        ? "status-warning"
        : "status-neutral";

  return (
    <span className={`status-pill ${colorClass}`}>
      {statusLabel(value)}
    </span>
  );
}

function StateMessage({
  loading,
  error,
  onRetry,
  children
}) {
  if (loading) {
    return (
      <div className="module-state">
        Loading records...
      </div>
    );
  }

  if (error) {
    return (
      <div className="module-state">
        <p className="form-error">{error}</p>

        {onRetry && (
          <button
            type="button"
            className="secondary-button"
            onClick={onRetry}
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  return children;
}

/* =========================================================
   TABLE COMPONENT
========================================================= */

function Table({
  data = [],
  columns = [],
  emptyMessage = "No records found."
}) {
  return (
    <div className="module-table-wrapper">
      <table className="module-table">
        <thead>
          <tr>
            {columns.map(column => (
              <th key={column.key}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length || 1}
                className="module-empty"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, index) => (
              <tr
                key={
                  row.id ||
                  row.payment_id ||
                  row.invoice_id ||
                  index
                }
              >
                {columns.map(column => (
                  <td key={column.key}>
                    {column.render
                      ? column.render(row)
                      : row[column.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   PRESCRIPTIONS MODULE
========================================================= */

export function PrescriptionsModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(
    typeof role === "object"
      ? role?.code || role?.name
      : role
  );

  const isPatient = normalizedRole === "patient";
  const isDoctor = normalizedRole === "doctor";
  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const prescriptionsResource = useRemoteList(
    ENDPOINTS.prescriptions,
    ["prescriptions"]
  );

  const recordsResource = useRemoteList(
    ENDPOINTS.medicalRecords,
    ["records", "medical_records"]
  );

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    appointment_id: "",
    diagnosis: "",
    notes: "",
    medicines: [emptyMedicine()]
  });

  const updateForm = event => {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateMedicine = (index, event) => {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      medicines: current.medicines.map((medicine, medicineIndex) =>
        medicineIndex === index
          ? {
              ...medicine,
              [name]: value
            }
          : medicine
      )
    }));
  };

  const addMedicine = () => {
    setForm(current => ({
      ...current,
      medicines: [
        ...current.medicines,
        emptyMedicine()
      ]
    }));
  };

  const removeMedicine = index => {
    setForm(current => ({
      ...current,
      medicines: current.medicines.filter(
        (_, medicineIndex) => medicineIndex !== index
      )
    }));
  };

  const refresh = () => {
    prescriptionsResource.load();
    recordsResource.load();
  };

  const submitPrescription = async event => {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!form.patient_id) {
      setError("Select a patient before saving the prescription.");
      return;
    }

    const medicines = form.medicines.filter(
      medicine => medicine.medicine_name.trim()
    );

    if (medicines.length === 0) {
      setError("Add at least one medicine.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.prescriptions, {
        method: "POST",
        body: {
          patient_id: form.patient_id,
          appointment_id: form.appointment_id || null,
          diagnosis: form.diagnosis || null,
          notes: form.notes || null,
          items: medicines.map(medicine => ({
            medicine_name: medicine.medicine_name,
            strength: medicine.strength || null,
            dosage: medicine.dosage || null,
            route: medicine.route || null,
            frequency: medicine.frequency || null,
            duration_days: Number(medicine.duration_days || 1),
            quantity: Number(medicine.quantity || 1),
            instructions: medicine.instructions || null
          }))
        }
      });

      setMessage("Prescription created successfully.");
      setForm({
        patient_id: "",
        appointment_id: "",
        diagnosis: "",
        notes: "",
        medicines: [emptyMedicine()]
      });
      setFormOpen(false);
      refresh();
    } catch (err) {
      setError(
        getError(err, "Unable to create the prescription.")
      );
    } finally {
      setSaving(false);
    }
  };

  const prescriptionColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "prescription_number",
      label: "Prescription",
      render: row =>
        row.prescription_number ||
        row.reference_number ||
        row.id ||
        "—"
    },
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill value={row.status} />
      )
    },
    {
      key: "items",
      label: "Medicines",
      render: row =>
        Array.isArray(row.items)
          ? row.items.map(item => item.medicine_name).join(", ")
          : Array.isArray(row.prescription_items)
            ? row.prescription_items.map(item => item.medicine_name).join(", ")
            : "—"
    }
  ];

  return (
    <section className="module-page">
      <Header
        title="Prescriptions"
        description={
          isPatient
            ? "View prescriptions issued to you."
            : "Create and review patient prescriptions."
        }
        action="Refresh"
        onAction={refresh}
      />

      {error && (
        <p className="form-error">{error}</p>
      )}

      {message && (
        <p className="module-help">{message}</p>
      )}

      {(isDoctor || isAdmin) && (
        <Panel
          title="Create prescription"
          action={formOpen ? "Close" : "New prescription"}
          onAction={() => {
            setFormOpen(open => !open);
            setError("");
            setMessage("");
          }}
        >
          {formOpen && (
            <form
              className="module-form"
              onSubmit={submitPrescription}
            >
              <Field label="Patient ID">
                <input
                  name="patient_id"
                  value={form.patient_id}
                  onChange={updateForm}
                  placeholder="Enter patient ID"
                  required
                />
              </Field>

              <Field label="Appointment ID (optional)">
                <input
                  name="appointment_id"
                  value={form.appointment_id}
                  onChange={updateForm}
                  placeholder="Enter appointment ID"
                />
              </Field>

              <Field label="Diagnosis">
                <textarea
                  name="diagnosis"
                  value={form.diagnosis}
                  onChange={updateForm}
                  rows="3"
                />
              </Field>

              <Field label="Prescription notes">
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={updateForm}
                  rows="3"
                />
              </Field>

              <div className="module-subsection">
                <div className="module-subsection-header">
                  <h3>Medication items</h3>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={addMedicine}
                  >
                    Add medicine
                  </button>
                </div>

                {form.medicines.map((medicine, index) => (
                  <div
                    className="module-form-card"
                    key={index}
                  >
                    <div className="module-form-grid">
                      <Field label="Medicine name">
                        <input
                          name="medicine_name"
                          value={medicine.medicine_name}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                          required
                        />
                      </Field>

                      <Field label="Strength">
                        <input
                          name="strength"
                          value={medicine.strength}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                          placeholder="e.g. 500mg"
                        />
                      </Field>

                      <Field label="Dosage">
                        <input
                          name="dosage"
                          value={medicine.dosage}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                          placeholder="e.g. 1 tablet"
                        />
                      </Field>

                      <Field label="Route">
                        <select
                          name="route"
                          value={medicine.route}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        >
                          <option value="oral">Oral</option>
                          <option value="topical">Topical</option>
                          <option value="injection">Injection</option>
                          <option value="inhalation">Inhalation</option>
                          <option value="ophthalmic">Ophthalmic</option>
                          <option value="other">Other</option>
                        </select>
                      </Field>

                      <Field label="Frequency">
                        <input
                          name="frequency"
                          value={medicine.frequency}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                          placeholder="e.g. Twice daily"
                        />
                      </Field>

                      <Field label="Duration (days)">
                        <input
                          type="number"
                          min="1"
                          name="duration_days"
                          value={medicine.duration_days}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Quantity">
                        <input
                          type="number"
                          min="1"
                          name="quantity"
                          value={medicine.quantity}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Instructions">
                        <input
                          name="instructions"
                          value={medicine.instructions}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                          placeholder="Additional instructions"
                        />
                      </Field>
                    </div>

                    {form.medicines.length > 1 && (
                      <button
                        type="button"
                        className="text-danger-button"
                        onClick={() => removeMedicine(index)}
                      >
                        Remove medicine
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <FormActions
                submitting={saving}
                onCancel={() => setFormOpen(false)}
                label="Create prescription"
              />
            </form>
          )}
        </Panel>
      )}

      <Panel
        title="Prescription records"
        action="Refresh"
        onAction={prescriptionsResource.load}
      >
        <StateMessage
          loading={prescriptionsResource.loading}
          error={prescriptionsResource.error}
          onRetry={prescriptionsResource.load}
        >
          <Table
            data={prescriptionsResource.data}
            columns={prescriptionColumns}
            emptyMessage="No prescriptions found."
          />
        </StateMessage>
      </Panel>

      <Panel
        title="Medical records"
        action="Refresh"
        onAction={recordsResource.load}
      >
        <StateMessage
          loading={recordsResource.loading}
          error={recordsResource.error}
          onRetry={recordsResource.load}
        >
          <Table
            data={recordsResource.data}
            columns={[
              {
                key: "patient",
                label: "Patient",
                render: row => patientLabel(row)
              },
              {
                key: "diagnosis",
                label: "Diagnosis",
                render: row => row.diagnosis || "—"
              },
              {
                key: "created_at",
                label: "Date",
                render: row => dateLabel(row.created_at)
              },
              {
                key: "doctor",
                label: "Doctor",
                render: row =>
                  row.doctor?.profile?.full_name ||
                  row.doctor_name ||
                  "—"
              }
            ]}
            emptyMessage="No medical records found."
          />
        </StateMessage>
      </Panel>
    </section>
  );
}

/* =========================================================
   PHARMACY MODULE
========================================================= */

export function PharmacyModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(
    typeof role === "object"
      ? role?.code || role?.name
      : role
  );

  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const isPharmacist = [
    "pharmacist",
    "pharmacy_staff",
    "pharmacy_manager",
    "pharmacy_technician"
  ].includes(normalizedRole);

  const isPatient = normalizedRole === "patient";

  const canManagePharmacy =
    isAdmin ||
    isPharmacist;

  const medicinesResource = useRemoteList(
    ENDPOINTS.pharmacyMedicines,
    ["medicines"]
  );

  const stockResource = useRemoteList(
    ENDPOINTS.pharmacyStock,
    ["stock", "items"]
  );

  const batchesResource = useRemoteList(
    ENDPOINTS.pharmacyBatches,
    ["batches"]
  );

  const movementsResource = useRemoteList(
    ENDPOINTS.pharmacyMovements,
    ["movements"]
  );

  const suppliersResource = useRemoteList(
    ENDPOINTS.pharmacySuppliers,
    ["suppliers"]
  );

  const lowStockResource = useRemoteList(
    ENDPOINTS.pharmacyLowStock,
    ["alerts", "medicines"]
  );

  const expiringResource = useRemoteList(
    ENDPOINTS.pharmacyExpiring,
    ["alerts", "batches"]
  );

  const expiredResource = useRemoteList(
    ENDPOINTS.pharmacyExpired,
    ["alerts", "batches"]
  );

  const [activeTab, setActiveTab] = useState("stock");
  const [medicineFormOpen, setMedicineFormOpen] = useState(false);
  const [receiveFormOpen, setReceiveFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [medicineForm, setMedicineForm] = useState({
    medicine_code: "",
    medicine_name: "",
    generic_name: "",
    brand_name: "",
    strength: "",
    dosage_form: "",
    route: "oral",
    unit_of_measure: "unit",
    reorder_level: "10",
    description: ""
  });

  const [receiveForm, setReceiveForm] = useState({
    medicine_id: "",
    quantity: "",
    unit_cost: "",
    selling_price: "",
    batch_number: "",
    expiry_date: "",
    supplier_id: "",
    notes: ""
  });

  const refreshPharmacy = () => {
    medicinesResource.load();
    stockResource.load();
    batchesResource.load();
    movementsResource.load();
    suppliersResource.load();
    lowStockResource.load();
    expiringResource.load();
    expiredResource.load();
  };

  const updateMedicineForm = event => {
    const { name, value } = event.target;

    setMedicineForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateReceiveForm = event => {
    const { name, value } = event.target;

    setReceiveForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const createMedicine = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canManagePharmacy) {
      setActionError("You do not have permission to add medicines.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.pharmacyCreateMedicine, {
        method: "POST",
        body: {
          medicine_code: medicineForm.medicine_code || null,
          medicine_name: medicineForm.medicine_name.trim(),
          generic_name: medicineForm.generic_name || null,
          brand_name: medicineForm.brand_name || null,
          strength: medicineForm.strength || null,
          dosage_form: medicineForm.dosage_form || null,
          route: medicineForm.route || null,
          unit_of_measure: medicineForm.unit_of_measure || "unit",
          reorder_level: Number(medicineForm.reorder_level || 0),
          description: medicineForm.description || null
        }
      });

      setActionMessage("Medicine added successfully.");
      setMedicineForm({
        medicine_code: "",
        medicine_name: "",
        generic_name: "",
        brand_name: "",
        strength: "",
        dosage_form: "",
        route: "oral",
        unit_of_measure: "unit",
        reorder_level: "10",
        description: ""
      });
      setMedicineFormOpen(false);
      refreshPharmacy();
    } catch (err) {
      setActionError(
        getError(err, "Unable to add the medicine.")
      );
    } finally {
      setSaving(false);
    }
  };

  const receiveStock = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canManagePharmacy) {
      setActionError("You do not have permission to receive stock.");
      return;
    }

    if (!receiveForm.medicine_id) {
      setActionError("Select a medicine.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.pharmacyReceiveStock, {
        method: "POST",
        body: {
          medicine_id: receiveForm.medicine_id,
          quantity: Number(receiveForm.quantity),
          unit_cost: Number(receiveForm.unit_cost),
          selling_price: Number(receiveForm.selling_price),
          batch_number: receiveForm.batch_number || null,
          expiry_date: receiveForm.expiry_date || null,
          supplier_id: receiveForm.supplier_id || null,
          notes: receiveForm.notes || null
        }
      });

      setActionMessage("Stock received successfully.");
      setReceiveForm({
        medicine_id: "",
        quantity: "",
        unit_cost: "",
        selling_price: "",
        batch_number: "",
        expiry_date: "",
        supplier_id: "",
        notes: ""
      });
      setReceiveFormOpen(false);
      refreshPharmacy();
    } catch (err) {
      setActionError(
        getError(err, "Unable to receive stock.")
      );
    } finally {
      setSaving(false);
    }
  };

  const medicineColumns = [
    {
      key: "medicine_name",
      label: "Medicine",
      render: row => row.medicine_name || row.name || "—"
    },
    {
      key: "generic_name",
      label: "Generic name",
      render: row => row.generic_name || "—"
    },
    {
      key: "strength",
      label: "Strength",
      render: row => row.strength || "—"
    },
    {
      key: "dosage_form",
      label: "Dosage form",
      render: row => row.dosage_form || "—"
    },
    {
      key: "unit_of_measure",
      label: "Unit",
      render: row => row.unit_of_measure || "—"
    },
    {
      key: "reorder_level",
      label: "Reorder level",
      render: row => row.reorder_level ?? "—"
    }
  ];

  const stockColumns = [
    {
      key: "medicine",
      label: "Medicine",
      render: row =>
        row.medicine?.medicine_name ||
        row.medicine_name ||
        row.name ||
        "—"
    },
    {
      key: "quantity",
      label: "Available quantity",
      render: row =>
        row.available_quantity ??
        row.quantity_available ??
        row.quantity ??
        "—"
    },
    {
      key: "reorder_level",
      label: "Reorder level",
      render: row =>
        row.reorder_level ??
        row.medicine?.reorder_level ??
        "—"
    },
    {
      key: "status",
      label: "Stock status",
      render: row => {
        const quantity = Number(
          row.available_quantity ??
          row.quantity_available ??
          row.quantity ??
          0
        );

        const reorderLevel = Number(
          row.reorder_level ??
          row.medicine?.reorder_level ??
          0
        );

        return (
          <StatusPill
            value={
              quantity <= 0
                ? "out_of_stock"
                : quantity <= reorderLevel
                  ? "low_stock"
                  : "available"
            }
          />
        );
      }
    }
  ];

  const batchColumns = [
    {
      key: "batch_number",
      label: "Batch number",
      render: row => row.batch_number || "—"
    },
    {
      key: "medicine",
      label: "Medicine",
      render: row =>
        row.medicine?.medicine_name ||
        row.medicine_name ||
        "—"
    },
    {
      key: "quantity",
      label: "Quantity",
      render: row =>
        row.remaining_quantity ??
        row.quantity_remaining ??
        row.quantity ??
        "—"
    },
    {
      key: "expiry_date",
      label: "Expiry date",
      render: row => dateLabel(row.expiry_date)
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill value={row.status || "available"} />
      )
    }
  ];

  const movementColumns = [
    {
      key: "medicine",
      label: "Medicine",
      render: row =>
        row.medicine?.medicine_name ||
        row.medicine_name ||
        "—"
    },
    {
      key: "movement_type",
      label: "Movement",
      render: row =>
        statusLabel(row.movement_type || row.type)
    },
    {
      key: "quantity",
      label: "Quantity",
      render: row => row.quantity ?? "—"
    },
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "notes",
      label: "Notes",
      render: row => row.notes || "—"
    }
  ];

  return (
    <section className="module-page">
      <Header
        title="Pharmacy"
        description={
          isPatient
            ? "View medicines and prescription information."
            : "Manage medicines, stock batches, stock movements and expiry alerts."
        }
        action="Refresh"
        onAction={refreshPharmacy}
      />

      {actionError && (
        <p className="form-error">{actionError}</p>
      )}

      {actionMessage && (
        <p className="module-help">{actionMessage}</p>
      )}

      {canManagePharmacy && (
        <div className="module-action-row">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setMedicineFormOpen(open => !open);
              setReceiveFormOpen(false);
              setActionError("");
            }}
          >
            {medicineFormOpen ? "Close" : "Add medicine"}
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setReceiveFormOpen(open => !open);
              setMedicineFormOpen(false);
              setActionError("");
            }}
          >
            {receiveFormOpen ? "Close" : "Receive stock"}
          </button>
        </div>
      )}

      {medicineFormOpen && canManagePharmacy && (
        <Panel title="Add medicine to hospital catalogue">
          <form
            className="module-form"
            onSubmit={createMedicine}
          >
            <div className="module-form-grid">
              <Field label="Medicine code">
                <input
                  name="medicine_code"
                  value={medicineForm.medicine_code}
                  onChange={updateMedicineForm}
                  placeholder="Optional internal code"
                />
              </Field>

              <Field label="Medicine name">
                <input
                  name="medicine_name"
                  value={medicineForm.medicine_name}
                  onChange={updateMedicineForm}
                  required
                />
              </Field>

              <Field label="Generic name">
                <input
                  name="generic_name"
                  value={medicineForm.generic_name}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Brand name">
                <input
                  name="brand_name"
                  value={medicineForm.brand_name}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Strength">
                <input
                  name="strength"
                  value={medicineForm.strength}
                  onChange={updateMedicineForm}
                  placeholder="e.g. 500mg"
                />
              </Field>

              <Field label="Dosage form">
                <input
                  name="dosage_form"
                  value={medicineForm.dosage_form}
                  onChange={updateMedicineForm}
                  placeholder="Tablet, capsule, syrup..."
                />
              </Field>

              <Field label="Route">
                <select
                  name="route"
                  value={medicineForm.route}
                  onChange={updateMedicineForm}
                >
                  <option value="oral">Oral</option>
                  <option value="topical">Topical</option>
                  <option value="injection">Injection</option>
                  <option value="inhalation">Inhalation</option>
                  <option value="ophthalmic">Ophthalmic</option>
                  <option value="other">Other</option>
                </select>
              </Field>

              <Field label="Unit of measure">
                <input
                  name="unit_of_measure"
                  value={medicineForm.unit_of_measure}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Reorder level">
                <input
                  type="number"
                  min="0"
                  name="reorder_level"
                  value={medicineForm.reorder_level}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Description">
                <textarea
                  name="description"
                  value={medicineForm.description}
                  onChange={updateMedicineForm}
                  rows="3"
                />
              </Field>
            </div>

            <FormActions
              submitting={saving}
              onCancel={() => setMedicineFormOpen(false)}
              label="Add medicine"
            />
          </form>
        </Panel>
      )}

      {receiveFormOpen && canManagePharmacy && (
        <Panel title="Receive medicine stock">
          <form
            className="module-form"
            onSubmit={receiveStock}
          >
            <div className="module-form-grid">
              <Field label="Medicine">
                <select
                  name="medicine_id"
                  value={receiveForm.medicine_id}
                  onChange={updateReceiveForm}
                  required
                >
                  <option value="">Select medicine</option>

                  {medicinesResource.data.map(medicine => (
                    <option
                      key={medicine.id}
                      value={medicine.id}
                    >
                      {medicine.medicine_name || medicine.name}
                      {medicine.strength
                        ? ` (${medicine.strength})`
                        : ""}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Quantity received">
                <input
                  type="number"
                  name="quantity"
                  min="1"
                  step="1"
                  value={receiveForm.quantity}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Unit cost (KES)">
                <input
                  type="number"
                  name="unit_cost"
                  min="0"
                  step="0.01"
                  value={receiveForm.unit_cost}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Selling price (KES)">
                <input
                  type="number"
                  name="selling_price"
                  min="0"
                  step="0.01"
                  value={receiveForm.selling_price}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Batch number">
                <input
                  name="batch_number"
                  value={receiveForm.batch_number}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Expiry date">
                <input
                  type="date"
                  name="expiry_date"
                  min={localDate()}
                  value={receiveForm.expiry_date}
                  onChange={updateReceiveForm}
                />
              </Field>

              <Field label="Supplier">
                <select
                  name="supplier_id"
                  value={receiveForm.supplier_id}
                  onChange={updateReceiveForm}
                >
                  <option value="">No supplier selected</option>

                  {suppliersResource.data.map(supplier => (
                    <option
                      key={supplier.id}
                      value={supplier.id}
                    >
                      {supplier.name ||
                        supplier.supplier_name ||
                        supplier.company_name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Notes">
                <textarea
                  name="notes"
                  value={receiveForm.notes}
                  onChange={updateReceiveForm}
                  rows="3"
                />
              </Field>
            </div>

            <FormActions
              submitting={saving}
              onCancel={() => setReceiveFormOpen(false)}
              label="Receive stock"
            />
          </form>
        </Panel>
      )}

      <div className="module-tabs">
        {[
          ["stock", "Current stock"],
          ["medicines", "Medicine catalogue"],
          ["batches", "Stock batches"],
          ["movements", "Stock movements"],
          ["low_stock", "Low stock"],
          ["expiring", "Expiring soon"],
          ["expired", "Expired"]
        ].map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            className={
              activeTab === tab
                ? "module-tab active"
                : "module-tab"
            }
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "stock" && (
        <Panel
          title="Current pharmacy stock"
          action="Refresh"
          onAction={stockResource.load}
        >
          <StateMessage
            loading={stockResource.loading}
            error={stockResource.error}
            onRetry={stockResource.load}
          >
            <Table
              data={stockResource.data}
              columns={stockColumns}
              emptyMessage="No stock records found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "medicines" && (
        <Panel
          title="Medicine catalogue"
          action="Refresh"
          onAction={medicinesResource.load}
        >
          <StateMessage
            loading={medicinesResource.loading}
            error={medicinesResource.error}
            onRetry={medicinesResource.load}
          >
            <Table
              data={medicinesResource.data}
              columns={medicineColumns}
              emptyMessage="No medicines found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "batches" && (
        <Panel
          title="Stock batches"
          action="Refresh"
          onAction={batchesResource.load}
        >
          <StateMessage
            loading={batchesResource.loading}
            error={batchesResource.error}
            onRetry={batchesResource.load}
          >
            <Table
              data={batchesResource.data}
              columns={batchColumns}
              emptyMessage="No stock batches found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "movements" && (
        <Panel
          title="Stock movements"
          action="Refresh"
          onAction={movementsResource.load}
        >
          <StateMessage
            loading={movementsResource.loading}
            error={movementsResource.error}
            onRetry={movementsResource.load}
          >
            <Table
              data={movementsResource.data}
              columns={movementColumns}
              emptyMessage="No stock movements found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "low_stock" && (
        <Panel
          title="Low stock alerts"
          action="Refresh"
          onAction={lowStockResource.load}
        >
          <StateMessage
            loading={lowStockResource.loading}
            error={lowStockResource.error}
            onRetry={lowStockResource.load}
          >
            <Table
              data={lowStockResource.data}
              columns={stockColumns}
              emptyMessage="No low stock alerts."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "expiring" && (
        <Panel
          title="Expiring stock"
          action="Refresh"
          onAction={expiringResource.load}
        >
          <StateMessage
            loading={expiringResource.loading}
            error={expiringResource.error}
            onRetry={expiringResource.load}
          >
            <Table
              data={expiringResource.data}
              columns={batchColumns}
              emptyMessage="No stock batches nearing expiry."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "expired" && (
        <Panel
          title="Expired stock"
          action="Refresh"
          onAction={expiredResource.load}
        >
          <StateMessage
            loading={expiredResource.loading}
            error={expiredResource.error}
            onRetry={expiredResource.load}
          >
            <Table
              data={expiredResource.data}
              columns={batchColumns}
              emptyMessage="No expired stock records."
            />
          </StateMessage>
        </Panel>
      )}
    </section>
  );
}

/* =========================================================
   LABORATORY MODULE
========================================================= */

export function LaboratoryModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(
    typeof role === "object"
      ? role?.code || role?.name
      : role
  );

  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const isDoctor = [
    "doctor",
    "medical_doctor"
  ].includes(normalizedRole);

  const isLabTechnician = [
    "lab_technician",
    "laboratory_technician",
    "lab_tech",
    "laboratory_staff"
  ].includes(normalizedRole);

  const isPatient = normalizedRole === "patient";

  const canViewLaboratory =
    isAdmin ||
    isDoctor ||
    isLabTechnician ||
    isPatient;

  const canRequestTest =
    isAdmin ||
    isDoctor ||
    isLabTechnician;

  const canRecordResults =
    isAdmin ||
    isLabTechnician;

  /* -------------------------------------------------------
     LABORATORY DATA
  ------------------------------------------------------- */

  const requestsResource = useRemoteList(
    ENDPOINTS.laboratoryRequests,
    ["requests", "laboratory_requests"]
  );

  const resultsResource = useRemoteList(
    ENDPOINTS.laboratoryResults,
    ["results", "laboratory_results"]
  );

  const patientsResource = useRemoteList(
    ENDPOINTS.patients,
    ["patients"]
  );

  const [activeTab, setActiveTab] = useState("requests");
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [resultFormOpen, setResultFormOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [requestForm, setRequestForm] = useState({
    patient_id: "",
    appointment_id: "",
    test_name: "",
    priority: "normal",
    clinical_notes: ""
  });

  const [resultForm, setResultForm] = useState({
    result_value: "",
    interpretation: "",
    notes: ""
  });

  const refreshLaboratory = () => {
    requestsResource.load();
    resultsResource.load();
    patientsResource.load();
  };

  const updateRequestForm = event => {
    const { name, value } = event.target;

    setRequestForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateResultForm = event => {
    const { name, value } = event.target;

    setResultForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const submitTestRequest = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canRequestTest) {
      setActionError(
        "You do not have permission to request laboratory tests."
      );
      return;
    }

    if (!requestForm.patient_id || !requestForm.test_name.trim()) {
      setActionError(
        "Select a patient and enter the laboratory test name."
      );
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.laboratoryRequests, {
        method: "POST",
        body: {
          patient_id: requestForm.patient_id,
          appointment_id: requestForm.appointment_id || null,
          test_name: requestForm.test_name.trim(),
          priority: requestForm.priority || "normal",
          clinical_notes: requestForm.clinical_notes || null
        }
      });

      setActionMessage("Laboratory test requested successfully.");
      setRequestForm({
        patient_id: "",
        appointment_id: "",
        test_name: "",
        priority: "normal",
        clinical_notes: ""
      });
      setRequestFormOpen(false);
      refreshLaboratory();
    } catch (err) {
      setActionError(
        getError(err, "Unable to request the laboratory test.")
      );
    } finally {
      setSaving(false);
    }
  };

  const openResultForm = request => {
    setSelectedRequest(request);
    setResultFormOpen(true);
    setResultForm({
      result_value: "",
      interpretation: "",
      notes: ""
    });
    setActionError("");
    setActionMessage("");
  };

  const submitResult = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canRecordResults) {
      setActionError(
        "You do not have permission to record laboratory results."
      );
      return;
    }

    if (!selectedRequest?.id) {
      setActionError("Select a laboratory request first.");
      return;
    }

    if (!resultForm.result_value.trim()) {
      setActionError("Enter the laboratory result.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(
        `${ENDPOINTS.laboratoryRequests}/${selectedRequest.id}/results`,
        {
          method: "POST",
          body: {
            result_value: resultForm.result_value.trim(),
            interpretation: resultForm.interpretation || null,
            notes: resultForm.notes || null
          }
        }
      );

      setActionMessage("Laboratory result recorded successfully.");
      setResultForm({
        result_value: "",
        interpretation: "",
        notes: ""
      });
      setSelectedRequest(null);
      setResultFormOpen(false);
      refreshLaboratory();
    } catch (err) {
      setActionError(
        getError(err, "Unable to record the laboratory result.")
      );
    } finally {
      setSaving(false);
    }
  };

  const requestColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "test_name",
      label: "Laboratory test",
      render: row => row.test_name || row.test?.name || "—"
    },
    {
      key: "priority",
      label: "Priority",
      render: row => (
        <StatusPill value={row.priority || "normal"} />
      )
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill value={row.status || "pending"} />
      )
    },
    {
      key: "requested_at",
      label: "Requested",
      render: row =>
        dateLabel(row.requested_at || row.created_at)
    },
    {
      key: "requested_by",
      label: "Requested by",
      render: row =>
        row.requested_by?.profile?.full_name ||
        row.doctor?.profile?.full_name ||
        row.requested_by_name ||
        row.doctor_name ||
        "—"
    },
    ...(canRecordResults
      ? [
          {
            key: "actions",
            label: "Actions",
            render: row => (
              <button
                type="button"
                className="primary-button small-button"
                onClick={() => openResultForm(row)}
                disabled={
                  ["completed", "cancelled"].includes(
                    normalizedStatus(row.status)
                  )
                }
              >
                Record result
              </button>
            )
          }
        ]
      : [])
  ];

  const resultColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "test_name",
      label: "Laboratory test",
      render: row =>
        row.test_name ||
        row.request?.test_name ||
        row.test?.name ||
        "—"
    },
    {
      key: "result_value",
      label: "Result",
      render: row => row.result_value || row.result || "—"
    },
    {
      key: "interpretation",
      label: "Interpretation",
      render: row => row.interpretation || "—"
    },
    {
      key: "created_at",
      label: "Recorded",
      render: row =>
        dateLabel(row.created_at || row.recorded_at)
    },
    {
      key: "recorded_by",
      label: "Recorded by",
      render: row =>
        row.recorded_by?.profile?.full_name ||
        row.technician?.profile?.full_name ||
        row.recorded_by_name ||
        row.technician_name ||
        "—"
    }
  ];

  if (!canViewLaboratory) {
    return (
      <section className="module-page">
        <Header
          title="Laboratory"
          description="Laboratory records are not available for your role."
        />

        <p className="form-error">
          You do not have permission to view laboratory records.
        </p>
      </section>
    );
  }

  return (
    <section className="module-page">
      <Header
        title="Laboratory"
        description={
          isPatient
            ? "View your laboratory requests and results."
            : "Request laboratory tests, review requests and access recorded results."
        }
        action="Refresh"
        onAction={refreshLaboratory}
      />

      {actionError && (
        <p className="form-error">
          {actionError}
        </p>
      )}

      {actionMessage && (
        <p className="module-help">
          {actionMessage}
        </p>
      )}

      {canRequestTest && (
        <Panel
          title="Laboratory test request"
          action={requestFormOpen ? "Close" : "Request test"}
          onAction={() => {
            setRequestFormOpen(open => !open);
            setResultFormOpen(false);
            setActionError("");
            setActionMessage("");
          }}
        >
          {requestFormOpen && (
            <form
              className="module-form"
              onSubmit={submitTestRequest}
            >
              <div className="module-form-grid">
                <Field label="Patient">
                  <select
                    name="patient_id"
                    value={requestForm.patient_id}
                    onChange={updateRequestForm}
                    required
                  >
                    <option value="">
                      Select patient
                    </option>

                    {patientsResource.data.map(patient => (
                      <option
                        key={patient.id}
                        value={patient.id}
                      >
                        {patient.profile?.full_name ||
                          patient.full_name ||
                          patient.patient_name ||
                          "Patient"}{" "}
                        ({patient.patient_number || patient.id})
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Appointment ID (optional)">
                  <input
                    name="appointment_id"
                    value={requestForm.appointment_id}
                    onChange={updateRequestForm}
                    placeholder="Enter appointment ID"
                  />
                </Field>

                <Field label="Laboratory test">
                  <input
                    name="test_name"
                    value={requestForm.test_name}
                    onChange={updateRequestForm}
                    placeholder="e.g. Full blood count"
                    required
                  />
                </Field>

                <Field label="Priority">
                  <select
                    name="priority"
                    value={requestForm.priority}
                    onChange={updateRequestForm}
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="emergency">Emergency</option>
                  </select>
                </Field>
              </div>

              <Field label="Clinical notes">
                <textarea
                  name="clinical_notes"
                  value={requestForm.clinical_notes}
                  onChange={updateRequestForm}
                  rows="3"
                  placeholder="Relevant clinical information"
                />
              </Field>

              {patientsResource.loading && (
                <p className="module-help">
                  Loading patients...
                </p>
              )}

              {patientsResource.error && (
                <p className="form-error">
                  Could not load patients: {patientsResource.error}
                </p>
              )}

              <FormActions
                submitting={saving}
                onCancel={() => setRequestFormOpen(false)}
                label="Submit test request"
              />
            </form>
          )}
        </Panel>
      )}

      {resultFormOpen && canRecordResults && (
        <Panel
          title={`Record result: ${
            selectedRequest?.test_name || "Laboratory test"
          }`}
        >
          <form
            className="module-form"
            onSubmit={submitResult}
          >
            <p className="module-help">
              Patient: {patientLabel(selectedRequest || {})}
            </p>

            <Field label="Result value">
              <textarea
                name="result_value"
                value={resultForm.result_value}
                onChange={updateResultForm}
                rows="3"
                required
                placeholder="Enter the laboratory findings or measured value"
              />
            </Field>

            <Field label="Interpretation">
              <textarea
                name="interpretation"
                value={resultForm.interpretation}
                onChange={updateResultForm}
                rows="3"
                placeholder="Normal, abnormal, positive, negative, etc."
              />
            </Field>

            <Field label="Additional notes">
              <textarea
                name="notes"
                value={resultForm.notes}
                onChange={updateResultForm}
                rows="3"
              />
            </Field>

            <FormActions
              submitting={saving}
              onCancel={() => {
                setResultFormOpen(false);
                setSelectedRequest(null);
              }}
              label="Save laboratory result"
            />
          </form>
        </Panel>
      )}

      <div className="module-tabs">
        <button
          type="button"
          className={
            activeTab === "requests"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => setActiveTab("requests")}
        >
          Test requests
        </button>

        <button
          type="button"
          className={
            activeTab === "results"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => setActiveTab("results")}
        >
          Test results
        </button>
      </div>

      {activeTab === "requests" && (
        <Panel
          title="Laboratory test requests"
          action="Refresh"
          onAction={requestsResource.load}
        >
          <StateMessage
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.load}
          >
            <Table
              data={requestsResource.data}
              columns={requestColumns}
              emptyMessage="No laboratory test requests found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "results" && (
        <Panel
          title="Laboratory test results"
          action="Refresh"
          onAction={resultsResource.load}
        >
          <StateMessage
            loading={resultsResource.loading}
            error={resultsResource.error}
            onRetry={resultsResource.load}
          >
            <Table
              data={resultsResource.data}
              columns={resultColumns}
              emptyMessage="No laboratory results found."
            />
          </StateMessage>
        </Panel>
      )}
    </section>
  );
}

/* =========================================================
   BILLING MODULE
========================================================= */

**Correction:** don't use the code block above. It doesn't faithfully match your uploaded file. I've checked the source again and confirmed the fix is only these two added lines in the existing `canRequestTest` condition. I'm going to give you the actual uploaded module, not a reconstructed version.

```jsx
  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(endpoint);
      setData(getRows(response, preferredKeys));
    } catch (err) {
      setError(getError(err, "Unable to load records."));
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    data,
    loading,
    error,
    load,
    setData
  };
}

/* =========================================================
   SHARED UI COMPONENTS
========================================================= */

function Panel({
  title,
  action,
  onAction,
  children
}) {
  return (
    <section className="module-panel">
      <div className="module-panel-header">
        <h2>{title}</h2>

        {action && (
          <button
            type="button"
            className="secondary-button"
            onClick={onAction}
          >
            {action}
          </button>
        )}
      </div>

      <div className="module-panel-content">
        {children}
      </div>
    </section>
  );
}

function Header({
  title,
  description,
  action,
  onAction
}) {
  return (
    <div className="module-header">
      <div>
        <h1>{title}</h1>

        {description && (
          <p>{description}</p>
        )}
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

function Field({ label, children }) {
  return (
    <label className="module-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function FormActions({
  onCancel,
  submitting,
  label
}) {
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
        {submitting ? "Saving..." : label}
      </button>
    </div>
  );
}

function StatusPill({ value }) {
  const normalized = normalizedStatus(value);

  const colorClass = [
    "completed",
    "approved",
    "paid",
    "finalized",
    "issued",
    "dispensed",
    "reviewed"
  ].includes(normalized)
    ? "status-success"
    : [
        "cancelled",
        "rejected",
        "failed",
        "expired",
        "overdue"
      ].includes(normalized)
      ? "status-danger"
      : [
          "pending",
          "draft",
          "processing",
          "in_progress",
          "partially_paid"
        ].includes(normalized)
        ? "status-warning"
        : "status-neutral";

  return (
    <span className={`status-pill ${colorClass}`}>
      {statusLabel(value)}
    </span>
  );
}

function StateMessage({
  loading,
  error,
  onRetry,
  children
}) {
  if (loading) {
    return (
      <div className="module-state">
        Loading records...
      </div>
    );
  }

  if (error) {
    return (
      <div className="module-state">
        <p className="form-error">{error}</p>

        {onRetry && (
          <button
            type="button"
            className="secondary-button"
            onClick={onRetry}
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  return children;
}

/* =========================================================
   TABLE COMPONENT
========================================================= */

function Table({
  data = [],
  columns = [],
  emptyMessage = "No records found."
}) {
  return (
    <div className="module-table-wrapper">
      <table className="module-table">
        <thead>
          <tr>
            {columns.map(column => (
              <th key={column.key}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {data.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length || 1}
                className="module-empty"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, index) => (
              <tr
                key={
                  row.id ||
                  row.payment_id ||
                  row.invoice_id ||
                  index
                }
              >
                {columns.map(column => (
                  <td key={column.key}>
                    {column.render
                      ? column.render(row)
                      : row[column.key] ?? "—"}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   PRESCRIPTIONS MODULE
========================================================= */

export function PrescriptionsModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(
    typeof role === "object"
      ? role?.code || role?.name
      : role
  );

  const isDoctor = [
    "doctor",
    "medical_doctor"
  ].includes(normalizedRole);

  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const isPatient = normalizedRole === "patient";

  const prescriptionsResource = useRemoteList(
    ENDPOINTS.prescriptions,
    ["prescriptions"]
  );

  const recordsResource = useRemoteList(
    ENDPOINTS.medicalRecords,
    ["records", "medical_records"]
  );

  const [activeTab, setActiveTab] = useState("prescriptions");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [formMessage, setFormMessage] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    appointment_id: "",
    diagnosis: "",
    notes: "",
    medicines: [emptyMedicine()]
  });

  const updateForm = event => {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateMedicine = (index, event) => {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      medicines: current.medicines.map((medicine, medicineIndex) =>
        medicineIndex === index
          ? {
              ...medicine,
              [name]: value
            }
          : medicine
      )
    }));
  };

  const addMedicine = () => {
    setForm(current => ({
      ...current,
      medicines: [
        ...current.medicines,
        emptyMedicine()
      ]
    }));
  };

  const removeMedicine = index => {
    setForm(current => ({
      ...current,
      medicines: current.medicines.filter(
        (_, medicineIndex) => medicineIndex !== index
      )
    }));
  };

  const refresh = () => {
    prescriptionsResource.load();
    recordsResource.load();
  };

  const submitPrescription = async event => {
    event.preventDefault();
    setFormError("");
    setFormMessage("");

    if (!form.patient_id) {
      setFormError("Select a patient before saving the prescription.");
      return;
    }

    const medicines = form.medicines.filter(
      medicine => medicine.medicine_name.trim()
    );

    if (medicines.length === 0) {
      setFormError("Add at least one medicine.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.prescriptions, {
        method: "POST",
        body: {
          patient_id: form.patient_id,
          appointment_id: form.appointment_id || null,
          diagnosis: form.diagnosis || null,
          notes: form.notes || null,
          items: medicines.map(medicine => ({
            medicine_name: medicine.medicine_name,
            strength: medicine.strength || null,
            dosage: medicine.dosage || null,
            route: medicine.route || null,
            frequency: medicine.frequency || null,
            duration_days: Number(medicine.duration_days || 1),
            quantity: Number(medicine.quantity || 1),
            instructions: medicine.instructions || null
          }))
        }
      });

      setFormMessage("Prescription created successfully.");
      setForm({
        patient_id: "",
        appointment_id: "",
        diagnosis: "",
        notes: "",
        medicines: [emptyMedicine()]
      });
      setFormOpen(false);
      refresh();
    } catch (err) {
      setFormError(
        getError(err, "Unable to create the prescription.")
      );
    } finally {
      setSaving(false);
    }
  };

  const prescriptionColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "prescription_number",
      label: "Prescription",
      render: row =>
        row.prescription_number ||
        row.reference_number ||
        row.id ||
        "—"
    },
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill value={row.status} />
      )
    },
    {
      key: "items",
      label: "Medicines",
      render: row =>
        Array.isArray(row.items)
          ? row.items.map(item => item.medicine_name).join(", ")
          : Array.isArray(row.prescription_items)
            ? row.prescription_items.map(item => item.medicine_name).join(", ")
            : "—"
    }
  ];

  const recordColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "diagnosis",
      label: "Diagnosis",
      render: row => row.diagnosis || "—"
    },
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "doctor",
      label: "Doctor",
      render: row =>
        row.doctor?.profile?.full_name ||
        row.doctor_name ||
        "—"
    }
  ];

  return (
    <section className="module-page">
      <Header
        title="Prescriptions"
        description={
          isPatient
            ? "View your prescriptions and medical records."
            : "Create prescriptions and review patient medication records."
        }
        action="Refresh"
        onAction={refresh}
      />

      {formError && (
        <p className="form-error">
          {formError}
        </p>
      )}

      {formMessage && (
        <p className="module-help">
          {formMessage}
        </p>
      )}

      {(isDoctor || isAdmin) && (
        <Panel
          title="Create prescription"
          action={formOpen ? "Close" : "New prescription"}
          onAction={() => {
            setFormOpen(open => !open);
            setFormError("");
            setFormMessage("");
          }}
        >
          {formOpen && (
            <form
              className="module-form"
              onSubmit={submitPrescription}
            >
              <div className="module-form-grid">
                <Field label="Patient ID">
                  <input
                    name="patient_id"
                    value={form.patient_id}
                    onChange={updateForm}
                    placeholder="Enter patient ID"
                    required
                  />
                </Field>

                <Field label="Appointment ID (optional)">
                  <input
                    name="appointment_id"
                    value={form.appointment_id}
                    onChange={updateForm}
                    placeholder="Enter appointment ID"
                  />
                </Field>

                <Field label="Diagnosis">
                  <textarea
                    name="diagnosis"
                    value={form.diagnosis}
                    onChange={updateForm}
                    rows="3"
                  />
                </Field>

                <Field label="Prescription notes">
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={updateForm}
                    rows="3"
                  />
                </Field>
              </div>

              <div className="module-subsection">
                <div className="module-subsection-header">
                  <h3>Medication items</h3>

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={addMedicine}
                  >
                    Add medicine
                  </button>
                </div>

                {form.medicines.map((medicine, index) => (
                  <div
                    className="module-form-card"
                    key={index}
                  >
                    <div className="module-form-grid">
                      <Field label="Medicine name">
                        <input
                          name="medicine_name"
                          value={medicine.medicine_name}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                          required
                        />
                      </Field>

                      <Field label="Strength">
                        <input
                          name="strength"
                          value={medicine.strength}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Dosage">
                        <input
                          name="dosage"
                          value={medicine.dosage}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Route">
                        <select
                          name="route"
                          value={medicine.route}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        >
                          <option value="oral">Oral</option>
                          <option value="topical">Topical</option>
                          <option value="injection">Injection</option>
                          <option value="inhalation">Inhalation</option>
                          <option value="ophthalmic">Ophthalmic</option>
                          <option value="other">Other</option>
                        </select>
                      </Field>

                      <Field label="Frequency">
                        <input
                          name="frequency"
                          value={medicine.frequency}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Duration (days)">
                        <input
                          type="number"
                          min="1"
                          name="duration_days"
                          value={medicine.duration_days}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Quantity">
                        <input
                          type="number"
                          min="1"
                          name="quantity"
                          value={medicine.quantity}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>

                      <Field label="Instructions">
                        <input
                          name="instructions"
                          value={medicine.instructions}
                          onChange={event =>
                            updateMedicine(index, event)
                          }
                        />
                      </Field>
                    </div>

                    {form.medicines.length > 1 && (
                      <button
                        type="button"
                        className="text-danger-button"
                        onClick={() => removeMedicine(index)}
                      >
                        Remove medicine
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <FormActions
                submitting={saving}
                onCancel={() => setFormOpen(false)}
                label="Create prescription"
              />
            </form>
          )}
        </Panel>
      )}

      <div className="module-tabs">
        <button
          type="button"
          className={
            activeTab === "prescriptions"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => setActiveTab("prescriptions")}
        >
          Prescriptions
        </button>

        <button
          type="button"
          className={
            activeTab === "records"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => setActiveTab("records")}
        >
          Medical records
        </button>
      </div>

      {activeTab === "prescriptions" && (
        <Panel
          title="Prescription records"
          action="Refresh"
          onAction={prescriptionsResource.load}
        >
          <StateMessage
            loading={prescriptionsResource.loading}
            error={prescriptionsResource.error}
            onRetry={prescriptionsResource.load}
          >
            <Table
              data={prescriptionsResource.data}
              columns={prescriptionColumns}
              emptyMessage="No prescriptions found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "records" && (
        <Panel
          title="Medical records"
          action="Refresh"
          onAction={recordsResource.load}
        >
          <StateMessage
            loading={recordsResource.loading}
            error={recordsResource.error}
            onRetry={recordsResource.load}
          >
            <Table
              data={recordsResource.data}
              columns={recordColumns}
              emptyMessage="No medical records found."
            />
          </StateMessage>
        </Panel>
      )}
    </section>
  );
}

/* =========================================================
   PHARMACY MODULE
========================================================= */

export function PharmacyModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(
    typeof role === "object"
      ? role?.code || role?.name
      : role
  );

  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const isPharmacist = [
    "pharmacist",
    "pharmacy_staff",
    "pharmacy_manager",
    "pharmacy_technician"
  ].includes(normalizedRole);

  const isPatient = normalizedRole === "patient";

  const canManagePharmacy =
    isAdmin ||
    isPharmacist;

  const medicinesResource = useRemoteList(
    ENDPOINTS.pharmacyMedicines,
    ["medicines"]
  );

  const stockResource = useRemoteList(
    ENDPOINTS.pharmacyStock,
    ["stock", "items"]
  );

  const batchesResource = useRemoteList(
    ENDPOINTS.pharmacyBatches,
    ["batches"]
  );

  const movementsResource = useRemoteList(
    ENDPOINTS.pharmacyMovements,
    ["movements"]
  );

  const suppliersResource = useRemoteList(
    ENDPOINTS.pharmacySuppliers,
    ["suppliers"]
  );

  const lowStockResource = useRemoteList(
    ENDPOINTS.pharmacyLowStock,
    ["alerts", "medicines"]
  );

  const expiringResource = useRemoteList(
    ENDPOINTS.pharmacyExpiring,
    ["alerts", "batches"]
  );

  const expiredResource = useRemoteList(
    ENDPOINTS.pharmacyExpired,
    ["alerts", "batches"]
  );

  const [activeTab, setActiveTab] = useState("stock");
  const [medicineFormOpen, setMedicineFormOpen] = useState(false);
  const [receiveFormOpen, setReceiveFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [medicineForm, setMedicineForm] = useState({
    medicine_code: "",
    medicine_name: "",
    generic_name: "",
    brand_name: "",
    strength: "",
    dosage_form: "",
    route: "oral",
    unit_of_measure: "unit",
    reorder_level: "10",
    description: ""
  });

  const [receiveForm, setReceiveForm] = useState({
    medicine_id: "",
    quantity: "",
    unit_cost: "",
    selling_price: "",
    batch_number: "",
    expiry_date: "",
    supplier_id: "",
    notes: ""
  });

  const refreshPharmacy = () => {
    medicinesResource.load();
    stockResource.load();
    batchesResource.load();
    movementsResource.load();
    suppliersResource.load();
    lowStockResource.load();
    expiringResource.load();
    expiredResource.load();
  };

  const updateMedicineForm = event => {
    const { name, value } = event.target;

    setMedicineForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateReceiveForm = event => {
    const { name, value } = event.target;

    setReceiveForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const createMedicine = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canManagePharmacy) {
      setActionError("You do not have permission to add medicines.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.pharmacyCreateMedicine, {
        method: "POST",
        body: {
          medicine_code: medicineForm.medicine_code || null,
          medicine_name: medicineForm.medicine_name.trim(),
          generic_name: medicineForm.generic_name || null,
          brand_name: medicineForm.brand_name || null,
          strength: medicineForm.strength || null,
          dosage_form: medicineForm.dosage_form || null,
          route: medicineForm.route || null,
          unit_of_measure: medicineForm.unit_of_measure || "unit",
          reorder_level: Number(medicineForm.reorder_level || 0),
          description: medicineForm.description || null
        }
      });

      setActionMessage("Medicine added successfully.");
      setMedicineForm({
        medicine_code: "",
        medicine_name: "",
        generic_name: "",
        brand_name: "",
        strength: "",
        dosage_form: "",
        route: "oral",
        unit_of_measure: "unit",
        reorder_level: "10",
        description: ""
      });
      setMedicineFormOpen(false);
      refreshPharmacy();
    } catch (err) {
      setActionError(
        getError(err, "Unable to add the medicine.")
      );
    } finally {
      setSaving(false);
    }
  };

  const receiveStock = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canManagePharmacy) {
      setActionError("You do not have permission to receive stock.");
      return;
    }

    if (!receiveForm.medicine_id) {
      setActionError("Select a medicine.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.pharmacyReceiveStock, {
        method: "POST",
        body: {
          medicine_id: receiveForm.medicine_id,
          quantity: Number(receiveForm.quantity),
          unit_cost: Number(receiveForm.unit_cost),
          selling_price: Number(receiveForm.selling_price),
          batch_number: receiveForm.batch_number || null,
          expiry_date: receiveForm.expiry_date || null,
          supplier_id: receiveForm.supplier_id || null,
          notes: receiveForm.notes || null
        }
      });

      setActionMessage("Stock received successfully.");
      setReceiveForm({
        medicine_id: "",
        quantity: "",
        unit_cost: "",
        selling_price: "",
        batch_number: "",
        expiry_date: "",
        supplier_id: "",
        notes: ""
      });
      setReceiveFormOpen(false);
      refreshPharmacy();
    } catch (err) {
      setActionError(
        getError(err, "Unable to receive stock.")
      );
    } finally {
      setSaving(false);
    }
  };

  const medicineColumns = [
    {
      key: "medicine_name",
      label: "Medicine",
      render: row => row.medicine_name || row.name || "—"
    },
    {
      key: "generic_name",
      label: "Generic name",
      render: row => row.generic_name || "—"
    },
    {
      key: "strength",
      label: "Strength",
      render: row => row.strength || "—"
    },
    {
      key: "dosage_form",
      label: "Dosage form",
      render: row => row.dosage_form || "—"
    },
    {
      key: "unit_of_measure",
      label: "Unit",
      render: row => row.unit_of_measure || "—"
    },
    {
      key: "reorder_level",
      label: "Reorder level",
      render: row => row.reorder_level ?? "—"
    }
  ];

  const stockColumns = [
    {
      key: "medicine",
      label: "Medicine",
      render: row =>
        row.medicine?.medicine_name ||
        row.medicine_name ||
        row.name ||
        "—"
    },
    {
      key: "quantity",
      label: "Available quantity",
      render: row =>
        row.available_quantity ??
        row.quantity_available ??
        row.quantity ??
        "—"
    },
    {
      key: "reorder_level",
      label: "Reorder level",
      render: row =>
        row.reorder_level ??
        row.medicine?.reorder_level ??
        "—"
    },
    {
      key: "status",
      label: "Stock status",
      render: row => {
        const quantity = Number(
          row.available_quantity ??
          row.quantity_available ??
          row.quantity ??
          0
        );

        const reorderLevel = Number(
          row.reorder_level ??
          row.medicine?.reorder_level ??
          0
        );

        return (
          <StatusPill
            value={
              quantity <= 0
                ? "out_of_stock"
                : quantity <= reorderLevel
                  ? "low_stock"
                  : "available"
            }
          />
        );
      }
    }
  ];

  const batchColumns = [
    {
      key: "batch_number",
      label: "Batch number",
      render: row => row.batch_number || "—"
    },
    {
      key: "medicine",
      label: "Medicine",
      render: row =>
        row.medicine?.medicine_name ||
        row.medicine_name ||
        "—"
    },
    {
      key: "quantity",
      label: "Quantity",
      render: row =>
        row.remaining_quantity ??
        row.quantity_remaining ??
        row.quantity ??
        "—"
    },
    {
      key: "expiry_date",
      label: "Expiry date",
      render: row => dateLabel(row.expiry_date)
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill value={row.status || "available"} />
      )
    }
  ];

  const movementColumns = [
    {
      key: "medicine",
      label: "Medicine",
      render: row =>
        row.medicine?.medicine_name ||
        row.medicine_name ||
        "—"
    },
    {
      key: "movement_type",
      label: "Movement",
      render: row =>
        statusLabel(row.movement_type || row.type)
    },
    {
      key: "quantity",
      label: "Quantity",
      render: row => row.quantity ?? "—"
    },
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "notes",
      label: "Notes",
      render: row => row.notes || "—"
    }
  ];

  return (
    <section className="module-page">
      <Header
        title="Pharmacy"
        description={
          isPatient
            ? "View your medicines and pharmacy information."
            : "Manage medicines, stock batches, stock movements and expiry alerts."
        }
        action="Refresh"
        onAction={refreshPharmacy}
      />

      {actionError && (
        <p className="form-error">
          {actionError}
        </p>
      )}

      {actionMessage && (
        <p className="module-help">
          {actionMessage}
        </p>
      )}

      {canManagePharmacy && (
        <div className="module-action-row">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setMedicineFormOpen(open => !open);
              setReceiveFormOpen(false);
              setActionError("");
              setActionMessage("");
            }}
          >
            {medicineFormOpen ? "Close" : "Add medicine"}
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              setReceiveFormOpen(open => !open);
              setMedicineFormOpen(false);
              setActionError("");
              setActionMessage("");
            }}
          >
            {receiveFormOpen ? "Close" : "Receive stock"}
          </button>
        </div>
      )}

      {medicineFormOpen && canManagePharmacy && (
        <Panel title="Add medicine to hospital catalogue">
          <form
            className="module-form"
            onSubmit={createMedicine}
          >
            <div className="module-form-grid">
              <Field label="Medicine code">
                <input
                  name="medicine_code"
                  value={medicineForm.medicine_code}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Medicine name">
                <input
                  name="medicine_name"
                  value={medicineForm.medicine_name}
                  onChange={updateMedicineForm}
                  required
                />
              </Field>

              <Field label="Generic name">
                <input
                  name="generic_name"
                  value={medicineForm.generic_name}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Brand name">
                <input
                  name="brand_name"
                  value={medicineForm.brand_name}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Strength">
                <input
                  name="strength"
                  value={medicineForm.strength}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Dosage form">
                <input
                  name="dosage_form"
                  value={medicineForm.dosage_form}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Route">
                <select
                  name="route"
                  value={medicineForm.route}
                  onChange={updateMedicineForm}
                >
                  <option value="oral">Oral</option>
                  <option value="topical">Topical</option>
                  <option value="injection">Injection</option>
                  <option value="inhalation">Inhalation</option>
                  <option value="ophthalmic">Ophthalmic</option>
                  <option value="other">Other</option>
                </select>
              </Field>

              <Field label="Unit of measure">
                <input
                  name="unit_of_measure"
                  value={medicineForm.unit_of_measure}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Reorder level">
                <input
                  type="number"
                  min="0"
                  name="reorder_level"
                  value={medicineForm.reorder_level}
                  onChange={updateMedicineForm}
                />
              </Field>

              <Field label="Description">
                <textarea
                  name="description"
                  value={medicineForm.description}
                  onChange={updateMedicineForm}
                  rows="3"
                />
              </Field>
            </div>

            <FormActions
              submitting={saving}
              onCancel={() => setMedicineFormOpen(false)}
              label="Add medicine"
            />
          </form>
        </Panel>
      )}

      {receiveFormOpen && canManagePharmacy && (
        <Panel title="Receive medicine stock">
          <form
            className="module-form"
            onSubmit={receiveStock}
          >
            <div className="module-form-grid">
              <Field label="Medicine">
                <select
                  name="medicine_id"
                  value={receiveForm.medicine_id}
                  onChange={updateReceiveForm}
                  required
                >
                  <option value="">
                    Select medicine
                  </option>

                  {medicinesResource.data.map(medicine => (
                    <option
                      key={medicine.id}
                      value={medicine.id}
                    >
                      {medicine.medicine_name || medicine.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Quantity received">
                <input
                  type="number"
                  name="quantity"
                  min="1"
                  value={receiveForm.quantity}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Unit cost (KES)">
                <input
                  type="number"
                  name="unit_cost"
                  min="0"
                  step="0.01"
                  value={receiveForm.unit_cost}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Selling price (KES)">
                <input
                  type="number"
                  name="selling_price"
                  min="0"
                  step="0.01"
                  value={receiveForm.selling_price}
                  onChange={updateReceiveForm}
                  required
                />
              </Field>

              <Field label="Batch number">
                <input
                  name="batch_number"
                  value={receiveForm.batch_number}
                  onChange={updateReceiveForm}
                />
              </Field>

              <Field label="Expiry date">
                <input
                  type="date"
                  name="expiry_date"
                  min={localDate()}
                  value={receiveForm.expiry_date}
                  onChange={updateReceiveForm}
                />
              </Field>

              <Field label="Supplier">
                <select
                  name="supplier_id"
                  value={receiveForm.supplier_id}
                  onChange={updateReceiveForm}
                >
                  <option value="">No supplier selected</option>

                  {suppliersResource.data.map(supplier => (
                    <option
                      key={supplier.id}
                      value={supplier.id}
                    >
                      {supplier.name ||
                        supplier.supplier_name ||
                        supplier.company_name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Notes">
                <textarea
                  name="notes"
                  value={receiveForm.notes}
                  onChange={updateReceiveForm}
                  rows="3"
                />
              </Field>
            </div>

            <FormActions
              submitting={saving}
              onCancel={() => setReceiveFormOpen(false)}
              label="Receive stock"
            />
          </form>
        </Panel>
      )}

      <div className="module-tabs">
        {[
          ["stock", "Current stock"],
          ["medicines", "Medicine catalogue"],
          ["batches", "Stock batches"],
          ["movements", "Stock movements"],
          ["low_stock", "Low stock"],
          ["expiring", "Expiring soon"],
          ["expired", "Expired"]
        ].map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            className={
              activeTab === tab
                ? "module-tab active"
                : "module-tab"
            }
            onClick={() => setActiveTab(tab)}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === "stock" && (
        <Panel
          title="Current pharmacy stock"
          action="Refresh"
          onAction={stockResource.load}
        >
          <StateMessage
            loading={stockResource.loading}
            error={stockResource.error}
            onRetry={stockResource.load}
          >
            <Table
              data={stockResource.data}
              columns={stockColumns}
              emptyMessage="No stock records found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "medicines" && (
        <Panel
          title="Medicine catalogue"
          action="Refresh"
          onAction={medicinesResource.load}
        >
          <StateMessage
            loading={medicinesResource.loading}
            error={medicinesResource.error}
            onRetry={medicinesResource.load}
          >
            <Table
              data={medicinesResource.data}
              columns={medicineColumns}
              emptyMessage="No medicines found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "batches" && (
        <Panel
          title="Stock batches"
          action="Refresh"
          onAction={batchesResource.load}
        >
          <StateMessage
            loading={batchesResource.loading}
            error={batchesResource.error}
            onRetry={batchesResource.load}
          >
            <Table
              data={batchesResource.data}
              columns={batchColumns}
              emptyMessage="No stock batches found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "movements" && (
        <Panel
          title="Stock movements"
          action="Refresh"
          onAction={movementsResource.load}
        >
          <StateMessage
            loading={movementsResource.loading}
            error={movementsResource.error}
            onRetry={movementsResource.load}
          >
            <Table
              data={movementsResource.data}
              columns={movementColumns}
              emptyMessage="No stock movements found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "low_stock" && (
        <Panel
          title="Low stock alerts"
          action="Refresh"
          onAction={lowStockResource.load}
        >
          <StateMessage
            loading={lowStockResource.loading}
            error={lowStockResource.error}
            onRetry={lowStockResource.load}
          >
            <Table
              data={lowStockResource.data}
              columns={stockColumns}
              emptyMessage="No low stock alerts."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "expiring" && (
        <Panel
          title="Expiring stock"
          action="Refresh"
          onAction={expiringResource.load}
        >
          <StateMessage
            loading={expiringResource.loading}
            error={expiringResource.error}
            onRetry={expiringResource.load}
          >
            <Table
              data={expiringResource.data}
              columns={batchColumns}
              emptyMessage="No stock batches nearing expiry."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "expired" && (
        <Panel
          title="Expired stock"
          action="Refresh"
          onAction={expiredResource.load}
        >
          <StateMessage
            loading={expiredResource.loading}
            error={expiredResource.error}
            onRetry={expiredResource.load}
          >
            <Table
              data={expiredResource.data}
              columns={batchColumns}
              emptyMessage="No expired stock records."
            />
          </StateMessage>
        </Panel>
      )}
    </section>
  );
}

/* =========================================================
   LABORATORY MODULE
========================================================= */

export function LaboratoryModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(
    typeof role === "object"
      ? role?.code || role?.name
      : role
  );

  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const isDoctor = [
    "doctor",
    "medical_doctor"
  ].includes(normalizedRole);

  const isLabTechnician = [
    "lab_technician",
    "laboratory_technician",
    "lab_tech",
    "laboratory_staff"
  ].includes(normalizedRole);

  const isPatient = normalizedRole === "patient";

  const canViewLaboratory =
    isAdmin ||
    isDoctor ||
    isLabTechnician ||
    isPatient;

  const canRequestTest =
    isAdmin ||
    isDoctor ||
    isLabTechnician;

  const canRecordResults =
    isAdmin ||
    isLabTechnician;

  /* -------------------------------------------------------
     LABORATORY DATA
  ------------------------------------------------------- */

  const requestsResource = useRemoteList(
    ENDPOINTS.laboratoryRequests,
    ["requests", "laboratory_requests"]
  );

  const resultsResource = useRemoteList(
    ENDPOINTS.laboratoryResults,
    ["results", "laboratory_results"]
  );

  const patientsResource = useRemoteList(
    ENDPOINTS.patients,
    ["patients", "registrations"]
  );

  const [activeTab, setActiveTab] = useState("requests");
  const [requestFormOpen, setRequestFormOpen] = useState(false);
  const [resultFormOpen, setResultFormOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  const [requestForm, setRequestForm] = useState({
    patient_id: "",
    appointment_id: "",
    test_name: "",
    priority: "normal",
    clinical_notes: ""
  });

  const [resultForm, setResultForm] = useState({
    result_value: "",
    interpretation: "",
    notes: ""
  });

  const refreshLaboratory = () => {
    requestsResource.load();
    resultsResource.load();
    patientsResource.load();
  };

  const updateRequestForm = event => {
    const { name, value } = event.target;

    setRequestForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateResultForm = event => {
    const { name, value } = event.target;

    setResultForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const submitTestRequest = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canRequestTest) {
      setActionError(
        "You do not have permission to request laboratory tests."
      );
      return;
    }

    if (!requestForm.patient_id || !requestForm.test_name.trim()) {
      setActionError(
        "Select a patient and enter the laboratory test name."
      );
      return;
    }

    setSaving(true);

    try {
      await apiRequest(ENDPOINTS.laboratoryRequests, {
        method: "POST",
        body: {
          patient_id: requestForm.patient_id,
          appointment_id: requestForm.appointment_id || null,
          test_name: requestForm.test_name.trim(),
          priority: requestForm.priority || "normal",
          clinical_notes: requestForm.clinical_notes || null
        }
      });

      setActionMessage("Laboratory test requested successfully.");
      setRequestForm({
        patient_id: "",
        appointment_id: "",
        test_name: "",
        priority: "normal",
        clinical_notes: ""
      });
      setRequestFormOpen(false);
      refreshLaboratory();
    } catch (err) {
      setActionError(
        getError(err, "Unable to request the laboratory test.")
      );
    } finally {
      setSaving(false);
    }
  };

  const openResultForm = request => {
    setSelectedRequest(request);
    setResultFormOpen(true);
    setResultForm({
      result_value: "",
      interpretation: "",
      notes: ""
    });
    setActionError("");
    setActionMessage("");
  };

  const submitResult = async event => {
    event.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!canRecordResults) {
      setActionError(
        "You do not have permission to record laboratory results."
      );
      return;
    }

    if (!selectedRequest?.id) {
      setActionError("Select a laboratory request first.");
      return;
    }

    if (!resultForm.result_value.trim()) {
      setActionError("Enter the laboratory result.");
      return;
    }

    setSaving(true);

    try {
      await apiRequest(
        `${ENDPOINTS.laboratoryRequests}/${selectedRequest.id}/results`,
        {
          method: "POST",
          body: {
            result_value: resultForm.result_value.trim(),
            interpretation: resultForm.interpretation || null,
            notes: resultForm.notes || null
          }
        }
      );

      setActionMessage("Laboratory result recorded successfully.");
      setResultForm({
        result_value: "",
        interpretation: "",
        notes: ""
      });
      setSelectedRequest(null);
      setResultFormOpen(false);
      refreshLaboratory();
    } catch (err) {
      setActionError(
        getError(err, "Unable to record the laboratory result.")
      );
    } finally {
      setSaving(false);
    }
  };

  const requestColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "test_name",
      label: "Test",
      render: row => row.test_name || "—"
    },
    {
      key: "priority",
      label: "Priority",
      render: row => (
        <StatusPill value={row.priority || "normal"} />
      )
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill value={row.status || "pending"} />
      )
    },
    {
      key: "requested_at",
      label: "Requested",
      render: row =>
        dateLabel(row.requested_at || row.created_at)
    },
    {
      key: "requested_by",
      label: "Requested by",
      render: row =>
        row.requested_by?.profile?.full_name ||
        row.doctor?.profile?.full_name ||
        row.requested_by_name ||
        "—"
    },
    ...(canRecordResults
      ? [
          {
            key: "actions",
            label: "Actions",
            render: row => (
              <button
                type="button"
                className="primary-button small-button"
                onClick={() => openResultForm(row)}
                disabled={
                  ["completed", "cancelled"].includes(
                    normalizedStatus(row.status)
                  )
                }
              >
                Record result
              </button>
            )
          }
        ]
      : [])
  ];

  const resultColumns = [
    {
      key: "patient",
      label: "Patient",
      render: row => patientLabel(row)
    },
    {
      key: "test_name",
      label: "Test",
      render: row =>
        row.test_name ||
        row.request?.test_name ||
        "—"
    },
    {
      key: "result_value",
      label: "Result",
      render: row => row.result_value || "—"
    },
    {
      key: "interpretation",
      label: "Interpretation",
      render: row => row.interpretation || "—"
    },
    {
      key: "created_at",
      label: "Recorded",
      render: row =>
        dateLabel(row.created_at || row.recorded_at)
    },
    {
      key: "recorded_by",
      label: "Recorded by",
      render: row =>
        row.recorded_by?.profile?.full_name ||
        row.technician?.profile?.full_name ||
        row.recorded_by_name ||
        "—"
    }
  ];

  if (!canViewLaboratory) {
    return (
      <section className="module-page">
        <Header
          title="Laboratory"
          description="Laboratory records are not available for your role."
        />

        <p className="form-error">
          You do not have permission to view laboratory records.
        </p>
      </section>
    );
  }

  return (
    <section className="module-page">
      <Header
        title="Laboratory"
        description={
          isPatient
            ? "View your laboratory requests and results."
            : "Request laboratory tests, review requests and access recorded results."
        }
        action="Refresh"
        onAction={refreshLaboratory}
      />

      {actionError && (
        <p className="form-error">
          {actionError}
        </p>
      )}

      {actionMessage && (
        <p className="module-help">
          {actionMessage}
        </p>
      )}

      {canRequestTest && (
        <Panel
          title="Request laboratory test"
          action={requestFormOpen ? "Close" : "Request test"}
          onAction={() => {
            setRequestFormOpen(open => !open);
            setResultFormOpen(false);
            setActionError("");
            setActionMessage("");
          }}
        >
          {requestFormOpen && (
            <form
              className="module-form"
              onSubmit={submitTestRequest}
            >
              <div className="module-form-grid">
                <Field label="Patient">
                  <select
                    name="patient_id"
                    value={requestForm.patient_id}
                    onChange={updateRequestForm}
                    required
                  >
                    <option value="">Select patient</option>

                    {patientsResource.data.map(patient => (
                      <option
                        key={patient.id}
                        value={patient.id}
                      >
                        {patient.profile?.full_name ||
                          patient.full_name ||
                          patient.patient_name ||
                          "Patient"}{" "}
                        ({patient.patient_number || patient.id})
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Appointment ID (optional)">
                  <input
                    name="appointment_id"
                    value={requestForm.appointment_id}
                    onChange={updateRequestForm}
                    placeholder="Enter appointment ID"
                  />
                </Field>

                <Field label="Laboratory test">
                  <input
                    name="test_name"
                    value={requestForm.test_name}
                    onChange={updateRequestForm}
                    placeholder="e.g. Full blood count"
                    required
                  />
                </Field>

                <Field label="Priority">
                  <select
                    name="priority"
                    value={requestForm.priority}
                    onChange={updateRequestForm}
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Urgent</option>
                    <option value="emergency">Emergency</option>
                  </select>
                </Field>
              </div>

              <Field label="Clinical notes">
                <textarea
                  name="clinical_notes"
                  value={requestForm.clinical_notes}
                  onChange={updateRequestForm}
                  rows="3"
                  placeholder="Relevant clinical information"
                />
              </Field>

              {patientsResource.loading && (
                <p className="module-help">
                  Loading patients...
                </p>
              )}

              {patientsResource.error && (
                <p className="form-error">
                  Could not load patients: {patientsResource.error}
                </p>
              )}

              <FormActions
                submitting={saving}
                onCancel={() => setRequestFormOpen(false)}
                label="Submit test request"
              />
            </form>
          )}
        </Panel>
      )}

      {resultFormOpen && canRecordResults && (
        <Panel
          title={`Record result: ${selectedRequest?.test_name || "Laboratory test"}`}
        >
          <form
            className="module-form"
            onSubmit={submitResult}
          >
            <p className="module-help">
              Patient: {patientLabel(selectedRequest || {})}
            </p>

            <Field label="Result value">
              <textarea
                name="result_value"
                value={resultForm.result_value}
                onChange={updateResultForm}
                rows="3"
                required
                placeholder="Enter the laboratory findings or measured value"
              />
            </Field>

            <Field label="Interpretation">
              <textarea
                name="interpretation"
                value={resultForm.interpretation}
                onChange={updateResultForm}
                rows="3"
                placeholder="Normal, abnormal, positive, negative, etc."
              />
            </Field>

            <Field label="Additional notes">
              <textarea
                name="notes"
                value={resultForm.notes}
                onChange={updateResultForm}
                rows="3"
              />
            </Field>

            <FormActions
              submitting={saving}
              onCancel={() => {
                setResultFormOpen(false);
                setSelectedRequest(null);
              }}
              label="Save laboratory result"
            />
          </form>
        </Panel>
      )}

      <div className="module-tabs">
        <button
          type="button"
          className={
            activeTab === "requests"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => setActiveTab("requests")}
        >
          Test requests
        </button>

        <button
          type="button"
          className={
            activeTab === "results"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => setActiveTab("results")}
        >
          Test results
        </button>
      </div>

      {activeTab === "requests" && (
        <Panel
          title="Laboratory test requests"
          action="Refresh"
          onAction={requestsResource.load}
        >
          <StateMessage
            loading={requestsResource.loading}
            error={requestsResource.error}
            onRetry={requestsResource.load}
          >
            <Table
              data={requestsResource.data}
              columns={requestColumns}
              emptyMessage="No laboratory requests found."
            />
          </StateMessage>
        </Panel>
      )}

      {activeTab === "results" && (
        <Panel
          title="Laboratory test results"
          action="Refresh"
          onAction={resultsResource.load}
        >
          <StateMessage
            loading={resultsResource.loading}
            error={resultsResource.error}
            onRetry={resultsResource.load}
          >
            <Table
              data={resultsResource.data}
              columns={resultColumns}
              emptyMessage="No laboratory results found."
            />
          </StateMessage>
        </Panel>
      )}
    </section>
  );
}

/* =========================================================
   BILLING MODULE
========================================================= */

The exact change in your original file is:

```jsx
  const canRequestTest =
    isAdmin ||
    isDoctor ||
    isLabTechnician;
