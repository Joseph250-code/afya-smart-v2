import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

const ENDPOINTS = {
  prescriptions: "/api/prescriptions",
  medicalRecords: "/api/medical-records",
  patients: "/api/patients",
  medicines: "/api/pharmacy/medicines",
  stock: "/api/pharmacy/stock",
  lowStock: "/api/pharmacy/alerts/low-stock",
  suppliers: "/api/pharmacy/suppliers",
  receiveStock: "/api/pharmacy/stock/receive",
  dispense: "/api/pharmacy/prescriptions/dispense",
  labRequests: "/api/laboratory/requests",
  labResults: "/api/laboratory/results",
  invoices: "/api/billing/invoices",
  myInvoices: "/api/billing/invoices/mine",
  outstanding: "/api/billing/outstanding",
  patientPayments: "/api/payments/mine",
  paymentHistory: "/api/payments/history"
};

const STAFF_ADMIN_ROLES = ["hospital_admin", "hospital_administrator"];
const PHARMACY_ROLES = ["pharmacist", ...STAFF_ADMIN_ROLES];
const LAB_REQUEST_ROLES = ["doctor", "lab_technician", ...STAFF_ADMIN_ROLES];
const LAB_PROCESS_ROLES = ["lab_technician", ...STAFF_ADMIN_ROLES];
const BILLING_ROLES = ["receptionist", "finance_officer", "accountant", ...STAFF_ADMIN_ROLES];

function rowsOf(response, keys = []) {
  if (Array.isArray(response)) return response;

  const payload = response?.data ?? response;
  if (Array.isArray(payload)) return payload;

  const candidates = [
    ...keys,
    "items",
    "results",
    "records",
    "rows",
    "data",
    "invoices",
    "payments",
    "prescriptions",
    "medicines",
    "stock",
    "patients",
    "medical_records",
    "requests",
    "suppliers",
    "batches"
  ];

  for (const key of candidates) {
    if (Array.isArray(payload?.[key])) return payload[key];
    if (Array.isArray(response?.[key])) return response[key];
    if (Array.isArray(response?.data?.[key])) return response.data[key];
  }

  if (payload?.data && typeof payload.data === "object") {
    for (const key of candidates) {
      if (Array.isArray(payload.data[key])) return payload.data[key];
    }
  }

  return [];
}

function objectOf(response, keys = []) {
  for (const key of keys) {
    if (response?.[key] && typeof response[key] === "object") return response[key];
    if (response?.data?.[key] && typeof response.data[key] === "object") return response.data[key];
  }
  return response?.data && typeof response.data === "object"
    ? response.data
    : response;
}

function dateLabel(value) {
  if (!value) return "—";

  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const [year, month, day] = String(value).split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("en-KE", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleString("en-KE");
}

function money(value, currency = "KES") {
  const amount = Number(value);
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: currency || "KES",
    maximumFractionDigits: 2
  }).format(Number.isFinite(amount) ? amount : 0);
}

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function patientLabel(item) {
  return (
    item?.patient?.full_name ||
    item?.patient?.name ||
    item?.patient_name ||
    item?.profile?.full_name ||
    item?.full_name ||
    item?.name ||
    item?.patient_id ||
    "—"
  );
}

function statusLabel(value) {
  return String(value || "pending")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function normalizedStatus(value) {
  return String(value || "").trim().toLowerCase();
}

function medicineName(medicine) {
  return (
    medicine?.medicine_name ||
    medicine?.generic_name ||
    medicine?.brand_name ||
    medicine?.name ||
    "Unnamed medicine"
  );
}

function getError(error, fallback) {
  return error?.message || fallback;
}

function getPayment(response) {
  return objectOf(response, ["payment", "data"]);
}

function getInvoiceBalance(invoice) {
  return Number(
    invoice?.balance_due ??
    invoice?.outstanding_balance ??
    invoice?.balance ??
    Math.max(
      0,
      Number(invoice?.total_amount ?? invoice?.total ?? 0) -
      Number(invoice?.amount_paid ?? 0)
    )
  );
}

function normalizeKenyanPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  return "";
}

function Field({ label, children }) {
  return (
    <label className="module-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Header({ title, description, action, onAction }) {
  return (
    <div className="dashboard-page-heading module-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && (
        <button type="button" className="primary-button" onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

function Panel({ title, action, onAction, children }) {
  return (
    <section className="module-panel">
      <div className="module-panel-heading">
        <h2>{title}</h2>
        {action && (
          <button type="button" className="secondary-button" onClick={onAction}>
            {action}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function StateMessage({ loading, error, onRetry, children }) {
  if (loading) return <div className="module-state">Loading data...</div>;

  if (error) {
    return (
      <div className="module-state module-error">
        <p>{error}</p>
        {onRetry && (
          <button type="button" className="secondary-button" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }

  return children;
}

function Table({ columns, data, emptyMessage }) {
  if (!data.length) return <div className="module-state">{emptyMessage}</div>;

  return (
    <div className="module-table-wrapper">
      <table className="module-table">
        <thead>
          <tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {data.map((item, index) => (
            <tr key={item.id || item.uuid || item.payment_id || item.invoice_id || index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render ? column.render(item) : item[column.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FormActions({ onCancel, submitting, label }) {
  return (
    <div className="module-form-actions">
      <button type="button" className="secondary-button" onClick={onCancel} disabled={submitting}>
        Cancel
      </button>
      <button type="submit" className="primary-button" disabled={submitting}>
        {submitting ? "Saving..." : label}
      </button>
    </div>
  );
}

function useRemoteList(endpoint, keys = []) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest(endpoint);
      setData(rowsOf(response, keys));
    } catch (err) {
      setError(getError(err, "Unable to load records."));
    } finally {
      setLoading(false);
    }
  }, [endpoint, keys.join("|")]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, setData, loading, error, load };
}

function usePatients(endpoint = ENDPOINTS.patients) {
  const resource = useRemoteList(endpoint, ["patients"]);
  return {
    patients: resource.data,
    patientsLoading: resource.loading,
    patientsError: resource.error,
    loadPatients: resource.load
  };
}

function StatusPill({ value }) {
  const status = normalizedStatus(value) || "pending";
  const tone =
    ["paid", "completed", "active", "dispensed", "successful", "verified"].includes(status)
      ? "status-success"
      : ["failed", "cancelled", "rejected", "expired", "reversed"].includes(status)
        ? "status-danger"
        : ["processing", "confirmed", "partially_paid", "partially_dispensed"].includes(status)
          ? "status-info"
          : "status-pending";

  return <span className={`status-pill ${tone}`}>{statusLabel(status)}</span>;
}

function emptyMedicine() {
  return {
    medicine_name: "",
    strength: "",
    dosage: "",
    route: "oral",
    frequency: "",
    duration_days: "",
    quantity: "",
    instructions: ""
  };
}

/* =========================================================
   PRESCRIPTIONS
========================================================= */

export function PrescriptionsModule() {
  const { role, membership } = useAuth();
  const normalizedRole = normalizedStatus(role);

  const prescriptionsResource = useRemoteList(ENDPOINTS.prescriptions, ["prescriptions"]);
  const recordsResource = useRemoteList(ENDPOINTS.medicalRecords, ["medical_records"]);

  const { data: prescriptions, loading, error, load } = prescriptionsResource;
  const {
    data: medicalRecords,
    loading: recordsLoading,
    error: recordsError,
    load: loadMedicalRecords
  } = recordsResource;

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [form, setForm] = useState({
    medical_record_id: "",
    clinical_instructions: "",
    valid_until: ""
  });
  const [items, setItems] = useState([emptyMedicine()]);

  const doctorMembershipId =
    membership?.id ||
    membership?.membership_id ||
    membership?.hospital_membership_id ||
    "";

  const canCreate = normalizedRole === "doctor";
  // Administrative staff may view records, but prescribing and issuing
  // medication orders remain doctor-only clinical actions.
  const canManage = canCreate;

  const finalizedRecords = useMemo(
    () => medicalRecords.filter((record) =>
      normalizedStatus(record.record_status || record.status) === "finalized"
    ),
    [medicalRecords]
  );

  const selectedRecord = finalizedRecords.find(
    (record) => String(record.id) === String(form.medical_record_id)
  );

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const updateItem = (index, event) => {
    setItems((current) => current.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [event.target.name]: event.target.value } : item
    ));
  };

  const submitPrescription = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!doctorMembershipId) {
      setFormError("Your active hospital membership could not be identified. Refresh your session or contact the hospital administrator.");
      return;
    }
    if (!selectedRecord) {
      setFormError("Select a finalized medical record before creating a prescription.");
      return;
    }
    if (!selectedRecord.patient_id) {
      setFormError("The selected medical record does not contain a patient reference.");
      return;
    }
    if (items.some((item) =>
      !item.medicine_name.trim() ||
      !item.dosage.trim() ||
      !item.frequency.trim() ||
      !Number.isInteger(Number(item.duration_days)) ||
      Number(item.duration_days) <= 0 ||
      !Number.isFinite(Number(item.quantity)) ||
      Number(item.quantity) <= 0
    )) {
      setFormError("Complete the medicine name, dosage, frequency, valid duration and quantity for every medicine.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(ENDPOINTS.prescriptions, {
        method: "POST",
        body: {
          patient_id: selectedRecord.patient_id,
          medical_record_id: form.medical_record_id,
          doctor_membership_id: doctorMembershipId,
          clinical_instructions: form.clinical_instructions.trim() || null,
          valid_until: form.valid_until || null,
          items: items.map((item) => ({
            medicine_name: item.medicine_name.trim(),
            strength: item.strength.trim() || null,
            dosage: item.dosage.trim(),
            route: item.route,
            frequency: item.frequency.trim(),
            duration_days: Number(item.duration_days),
            quantity: Number(item.quantity),
            instructions: item.instructions.trim() || null
          }))
        }
      });

      setForm({ medical_record_id: "", clinical_instructions: "", valid_until: "" });
      setItems([emptyMedicine()]);
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(getError(err, "Unable to create prescription."));
    } finally {
      setSubmitting(false);
    }
  };

  const changePrescriptionStatus = async (prescription, action) => {
    if (!prescription?.id) return;
    setActionError("");

    if (action === "issue") {
      if (!window.confirm(`Issue prescription ${prescription.prescription_number || prescription.id}? It will become available to the pharmacy.`)) return;
    }

    let reason;
    if (action === "cancel") {
      reason = window.prompt("Enter the reason for cancelling this prescription:");
      if (!reason?.trim()) return;
    }

    try {
      await apiRequest(`${ENDPOINTS.prescriptions}/${encodeURIComponent(prescription.id)}/${action}`, {
        method: "POST",
        ...(reason ? { body: { reason: reason.trim() } } : {})
      });
      await load();
    } catch (err) {
      setActionError(getError(err, `Unable to ${action} prescription.`));
    }
  };

  return (
    <section className="module-page">
      <Header
        title="Prescriptions"
        description="Create prescriptions from finalized medical records, issue them and track their pharmacy status."
        action={canCreate ? "New prescription" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
          loadMedicalRecords();
        }}
      />

      {formOpen && canCreate && (
        <form className="module-form" onSubmit={submitPrescription}>
          <h2>Create prescription</h2>

          <Field label="Finalized medical record">
            <select name="medical_record_id" value={form.medical_record_id} onChange={updateForm} required disabled={recordsLoading}>
              <option value="">{recordsLoading ? "Loading medical records..." : "Select finalized medical record"}</option>
              {finalizedRecords.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.record_number || record.id} | {patientLabel(record)} | {dateLabel(record.created_at)}
                </option>
              ))}
            </select>
          </Field>

          {recordsError && <p className="form-error">{recordsError}</p>}
          {!recordsLoading && finalizedRecords.length === 0 && (
            <p className="module-state">No finalized medical records are available. Finalize a medical record before prescribing.</p>
          )}

          {selectedRecord && (
            <div className="module-nested-form">
              <p><strong>Patient:</strong> {patientLabel(selectedRecord)}</p>
              <p><strong>Medical record:</strong> {selectedRecord.record_number || selectedRecord.id}</p>
            </div>
          )}

          <Field label="Clinical instructions">
            <textarea name="clinical_instructions" value={form.clinical_instructions} onChange={updateForm} rows="3" placeholder="Additional instructions for the pharmacy or patient" />
          </Field>

          <Field label="Prescription valid until">
            <input type="date" name="valid_until" value={form.valid_until} min={localDate()} onChange={updateForm} />
          </Field>

          <div className="module-panel-heading">
            <h2>Prescribed medicines</h2>
            <button type="button" className="secondary-button" onClick={() => setItems((current) => [...current, emptyMedicine()])}>Add medicine</button>
          </div>

          {items.map((item, index) => (
            <div className="module-nested-form" key={index}>
              <div className="module-panel-heading">
                <h3>Medicine {index + 1}</h3>
                {items.length > 1 && (
                  <button type="button" className="text-button danger-text" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
                )}
              </div>
              <div className="module-form-grid">
                <Field label="Medicine name"><input name="medicine_name" value={item.medicine_name} onChange={(event) => updateItem(index, event)} required /></Field>
                <Field label="Strength"><input name="strength" value={item.strength} onChange={(event) => updateItem(index, event)} placeholder="e.g. 500 mg" /></Field>
                <Field label="Dosage"><input name="dosage" value={item.dosage} onChange={(event) => updateItem(index, event)} placeholder="e.g. 1 tablet" required /></Field>
                <Field label="Route">
                  <select name="route" value={item.route} onChange={(event) => updateItem(index, event)}>
                    {["oral", "topical", "intravenous", "intramuscular", "subcutaneous", "inhalation", "ophthalmic", "otic", "rectal", "other"].map((route) => <option key={route} value={route}>{statusLabel(route)}</option>)}
                  </select>
                </Field>
                <Field label="Frequency"><input name="frequency" value={item.frequency} onChange={(event) => updateItem(index, event)} placeholder="e.g. Twice daily" required /></Field>
                <Field label="Duration in days"><input type="number" min="1" step="1" name="duration_days" value={item.duration_days} onChange={(event) => updateItem(index, event)} required /></Field>
                <Field label="Quantity"><input type="number" min="0.01" step="0.01" name="quantity" value={item.quantity} onChange={(event) => updateItem(index, event)} required /></Field>
                <Field label="Patient instructions"><input name="instructions" value={item.instructions} onChange={(event) => updateItem(index, event)} placeholder="e.g. Take after meals" /></Field>
              </div>
            </div>
          ))}

          {formError && <p className="form-error">{formError}</p>}
          <FormActions onCancel={() => setFormOpen(false)} submitting={submitting} label="Create prescription" />
        </form>
      )}

      {actionError && <p className="form-error">{actionError}</p>}

      <Panel title="Prescription records" action="Refresh" onAction={load}>
        <StateMessage loading={loading} error={error} onRetry={load}>
          <Table
            data={prescriptions}
            emptyMessage="No prescriptions found."
            columns={[
              { key: "prescription_number", label: "Prescription" },
              { key: "patient", label: "Patient", render: patientLabel },
              { key: "created_at", label: "Date", render: (row) => dateLabel(row.created_at) },
              { key: "prescription_status", label: "Status", render: (row) => <StatusPill value={row.prescription_status || row.status} /> },
              { key: "dispensing_status", label: "Pharmacy status", render: (row) => <StatusPill value={row.dispensing_status || "pending"} /> },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  const status = normalizedStatus(row.prescription_status || row.status);
                  if (!canManage) return "—";
                  return (
                    <div className="table-actions">
                      {status === "draft" && <button type="button" className="primary-button small-button" onClick={() => changePrescriptionStatus(row, "issue")}>Issue</button>}
                      {["draft", "issued"].includes(status) && <button type="button" className="secondary-button small-button" onClick={() => changePrescriptionStatus(row, "cancel")}>Cancel</button>}
                    </div>
                  );
                }
              }
            ]}
          />
        </StateMessage>
      </Panel>
    </section>
  );
}

/* =========================================================
   PHARMACY
========================================================= */

export function PharmacyModule() {
  const { role } = useAuth();
  const normalizedRole = normalizedStatus(role);
  const canManage = PHARMACY_ROLES.includes(normalizedRole);

  const medicinesResource = useRemoteList(ENDPOINTS.medicines, ["medicines"]);
  const { data: medicines, loading: medicinesLoading, error: medicinesError, load: loadMedicines } = medicinesResource;

  const [stock, setStock] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [form, setForm] = useState({
    medicine_id: "",
    supplier_id: "",
    batch_number: "",
    quantity_received: "",
    unit_cost: "",
    selling_price: "",
    expiry_date: ""
  });

  const loadPharmacyData = useCallback(async () => {
    setStockLoading(true);
    setStockError("");
    const tasks = [
      ["stock", ENDPOINTS.stock, setStock, ["stock", "batches"]],
      ["low stock", ENDPOINTS.lowStock, setLowStock, ["alerts", "medicines"]],
      ["prescriptions", ENDPOINTS.prescriptions, setPrescriptions, ["prescriptions"]],
      ["suppliers", ENDPOINTS.suppliers, setSuppliers, ["suppliers"]]
    ];

    const results = await Promise.allSettled(tasks.map(([, endpoint]) => apiRequest(endpoint)));
    const failures = [];

    results.forEach((result, index) => {
      const [label, , setter, keys] = tasks[index];
      if (result.status === "fulfilled") {
        setter(rowsOf(result.value, keys));
      } else {
        setter([]);
        failures.push(`${label}: ${getError(result.reason, "could not be loaded")}`);
      }
    });

    setStockError(failures.join(" · "));
    setStockLoading(false);
  }, []);

  useEffect(() => {
    loadPharmacyData();
  }, [loadPharmacyData]);

  const updateForm = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const receiveStock = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.medicine_id || !form.batch_number.trim() || !form.quantity_received || Number(form.quantity_received) <= 0 || !form.expiry_date) {
      setFormError("Complete the medicine, batch number, positive quantity and expiry date.");
      return;
    }
    if (form.expiry_date < localDate()) {
      setFormError("An expired batch cannot be received into available stock.");
      return;
    }
    if (form.selling_price === "" || !Number.isFinite(Number(form.selling_price)) || Number(form.selling_price) < 0) {
      setFormError("Enter a valid selling price for this batch.");
      return;
    }
    if (form.unit_cost !== "" && (!Number.isFinite(Number(form.unit_cost)) || Number(form.unit_cost) < 0)) {
      setFormError("Enter a valid unit cost.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(ENDPOINTS.receiveStock, {
        method: "POST",
        body: {
          medicine_id: form.medicine_id,
          supplier_id: form.supplier_id || null,
          batch_number: form.batch_number.trim(),
          quantity_received: Number(form.quantity_received),
          unit_cost: Number(form.unit_cost || 0),
          selling_price: Number(form.selling_price),
          expiry_date: form.expiry_date
        }
      });

      setForm({
        medicine_id: "",
        supplier_id: "",
        batch_number: "",
        quantity_received: "",
        unit_cost: "",
        selling_price: "",
        expiry_date: ""
      });
      setFormOpen(false);
      await Promise.all([loadMedicines(), loadPharmacyData()]);
    } catch (err) {
      setFormError(getError(err, "Unable to receive stock."));
    } finally {
      setSubmitting(false);
    }
  };

  const dispensePrescription = async (prescription) => {
    if (!prescription?.id) return;
    setActionError("");

    const status = normalizedStatus(prescription.prescription_status || prescription.status);
    if (status !== "issued") {
      setActionError("Only issued prescriptions can be dispensed.");
      return;
    }

    if (!window.confirm(`Confirm dispensing prescription ${prescription.prescription_number || prescription.id}? The server will validate stock batches and perform the stock deduction atomically.`)) return;

    try {
      await apiRequest(ENDPOINTS.dispense, {
        method: "POST",
        body: { prescription_id: prescription.id }
      });
      await Promise.all([loadPharmacyData(), loadMedicines()]);
    } catch (err) {
      setActionError(getError(err, "Unable to dispense prescription."));
    }
  };

  const pendingPrescriptions = useMemo(
    () => prescriptions.filter((item) =>
      normalizedStatus(item.prescription_status || item.status) === "issued" &&
      !["dispensed", "cancelled"].includes(normalizedStatus(item.dispensing_status))
    ),
    [prescriptions]
  );

  const lowStockCount = lowStock.length;

  return (
    <section className="module-page">
      <Header
        title="Pharmacy management"
        description="Manage medicine catalogue, supplier deliveries, stock batches and prescription dispensing."
        action={canManage ? "Receive stock" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
        }}
      />

      {formOpen && canManage && (
        <form className="module-form" onSubmit={receiveStock}>
          <h2>Receive medicine stock</h2>
          <div className="module-form-grid">
            <Field label="Medicine">
              <select name="medicine_id" value={form.medicine_id} onChange={updateForm} required disabled={medicinesLoading}>
                <option value="">{medicinesLoading ? "Loading medicines..." : "Select medicine"}</option>
                {medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicineName(medicine)}{medicine.strength ? ` ${medicine.strength}` : ""}</option>)}
              </select>
            </Field>
            <Field label="Supplier">
              <select name="supplier_id" value={form.supplier_id} onChange={updateForm}>
                <option value="">No supplier selected</option>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name || supplier.supplier_name || supplier.company_name || supplier.id}</option>)}
              </select>
            </Field>
            <Field label="Batch number"><input name="batch_number" value={form.batch_number} onChange={updateForm} required /></Field>
            <Field label="Quantity received"><input type="number" min="0.01" step="0.01" name="quantity_received" value={form.quantity_received} onChange={updateForm} required /></Field>
            <Field label="Unit cost (KES)"><input type="number" min="0" step="0.01" name="unit_cost" value={form.unit_cost} onChange={updateForm} /></Field>
            <Field label="Selling price (KES)"><input type="number" min="0" step="0.01" name="selling_price" value={form.selling_price} onChange={updateForm} required /></Field>
            <Field label="Expiry date"><input type="date" min={localDate()} name="expiry_date" value={form.expiry_date} onChange={updateForm} required /></Field>
          </div>
          {formError && <p className="form-error">{formError}</p>}
          <FormActions onCancel={() => setFormOpen(false)} submitting={submitting} label="Record received stock" />
        </form>
      )}

      {actionError && <p className="form-error">{actionError}</p>}

      <div className="module-stats-grid">
        <div className="module-stat-card"><span>Medicine catalogue</span><strong>{medicines.length}</strong></div>
        <div className="module-stat-card"><span>Low stock alerts</span><strong>{lowStockCount}</strong></div>
        <div className="module-stat-card"><span>Awaiting dispensing</span><strong>{pendingPrescriptions.length}</strong></div>
      </div>

      <Panel title="Medicine stock" action="Refresh" onAction={() => { loadMedicines(); loadPharmacyData(); }}>
        <StateMessage loading={medicinesLoading || stockLoading} error={medicinesError || stockError} onRetry={() => { loadMedicines(); loadPharmacyData(); }}>
          <Table data={stock} emptyMessage="No stock batches found." columns={[
            { key: "medicine", label: "Medicine", render: (row) => row.medicine_name || row.generic_name || row.medicine?.medicine_name || row.medicine?.generic_name || "—" },
            { key: "batch_number", label: "Batch" },
            { key: "available_stock", label: "Available", render: (row) => row.available_stock ?? row.quantity_available ?? row.quantity_remaining ?? row.quantity ?? 0 },
            { key: "reorder_level", label: "Reorder level", render: (row) => row.reorder_level ?? row.medicine?.reorder_level ?? "—" },
            { key: "expiry_date", label: "Expiry", render: (row) => dateLabel(row.expiry_date) }
          ]} />
        </StateMessage>
      </Panel>

      <Panel title="Low stock alerts" action="Refresh" onAction={loadPharmacyData}>
        <Table data={lowStock} emptyMessage="No low-stock alerts." columns={[
          { key: "medicine_name", label: "Medicine", render: (row) => row.medicine_name || row.generic_name || row.medicine?.generic_name || medicineName(row.medicine || row) },
          { key: "available_stock", label: "Available", render: (row) => row.available_stock ?? row.quantity_available ?? 0 },
          { key: "reorder_level", label: "Reorder level", render: (row) => row.reorder_level ?? row.medicine?.reorder_level ?? "—" }
        ]} />
      </Panel>

      <Panel title="Prescriptions awaiting dispensing" action="Refresh" onAction={loadPharmacyData}>
        <Table data={pendingPrescriptions} emptyMessage="No issued prescriptions are waiting for dispensing." columns={[
          { key: "patient", label: "Patient", render: patientLabel },
          { key: "prescription_number", label: "Prescription" },
          { key: "created_at", label: "Date", render: (row) => dateLabel(row.created_at) },
          { key: "dispensing_status", label: "Dispensing status", render: (row) => <StatusPill value={row.dispensing_status || "pending"} /> },
          { key: "action", label: "Action", render: (row) => canManage ? <button type="button" className="primary-button small-button" onClick={() => dispensePrescription(row)}>Dispense</button> : "—" }
        ]} />
      </Panel>
    </section>
  );
}

/* =========================================================
   LABORATORY
========================================================= */

export function LaboratoryModule() {
  const { role } = useAuth();
  const normalizedRole = normalizedStatus(role);
  const canRequest = LAB_REQUEST_ROLES.includes(normalizedRole);
  const canProcess = LAB_PROCESS_ROLES.includes(normalizedRole);

  const requestsResource = useRemoteList(ENDPOINTS.labRequests, ["requests"]);
  const resultsResource = useRemoteList(ENDPOINTS.labResults, ["results", "laboratory_results"]);
  const { data: requests, loading, error, load } = requestsResource;
  const {
    data: laboratoryResults,
    loading: resultsLoading,
    error: resultsError,
    load: loadResults
  } = resultsResource;
  const { patients, patientsLoading, patientsError } = usePatients();

  const [formOpen, setFormOpen] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [requestForm, setRequestForm] = useState({
    patient_id: "",
    appointment_id: "",
    test_name: "",
    priority: "normal",
    clinical_notes: ""
  });
  const [resultForm, setResultForm] = useState({
    result: "",
    interpretation: "",
    notes: ""
  });

  const updateRequestForm = (event) => setRequestForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submitRequest = async (event) => {
    event.preventDefault();
    setFormError("");
    if (!requestForm.patient_id || !requestForm.test_name.trim()) {
      setFormError("Select a patient and enter the requested test.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(ENDPOINTS.labRequests, {
        method: "POST",
        body: {
          patient_id: requestForm.patient_id,
          appointment_id: requestForm.appointment_id.trim() || null,
          test_name: requestForm.test_name.trim(),
          priority: requestForm.priority,
          clinical_notes: requestForm.clinical_notes.trim() || null
        }
      });
      setRequestForm({ patient_id: "", appointment_id: "", test_name: "", priority: "normal", clinical_notes: "" });
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(getError(err, "Unable to create laboratory request."));
    } finally {
      setSubmitting(false);
    }
  };

  const openResultForm = (request) => {
    setSelectedRequest(request);
    setResultForm({ result: "", interpretation: "", notes: "" });
    setFormError("");
    setResultOpen(true);
  };

  const submitResult = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!selectedRequest?.id || !resultForm.result.trim()) {
      setFormError("Enter the laboratory result before saving.");
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest(
        `${ENDPOINTS.labRequests}/${encodeURIComponent(selectedRequest.id)}/results`,
        {
          method: "POST",
          body: {
            result_value: resultForm.result.trim(),
            interpretation: resultForm.interpretation.trim() || null,
            notes: resultForm.notes.trim() || null
          }
        }
      );

      setResultOpen(false);
      setSelectedRequest(null);
      await Promise.all([load(), loadResults()]);
    } catch (err) {
      setFormError(getError(err, "Unable to save laboratory result."));
    } finally {
      setSubmitting(false);
    }
  };

  const completedStatuses = ["completed", "resulted", "cancelled", "released"];
  const pendingRequests = requests.filter((request) => !completedStatuses.includes(normalizedStatus(request.status)));

  return (
    <section className="module-page">
      <Header title="Laboratory" description="Track test requests, process samples and record laboratory results." action={canRequest ? "New test request" : null} onAction={() => setFormOpen((value) => !value)} />

      {formOpen && canRequest && (
        <form className="module-form" onSubmit={submitRequest}>
          <h2>Request laboratory test</h2>
          <Field label="Patient">
            <select name="patient_id" value={requestForm.patient_id} onChange={updateRequestForm} required disabled={patientsLoading}>
              <option value="">{patientsLoading ? "Loading patients..." : "Select patient"}</option>
              {patients.map((patient) => <option key={patient.id || patient.profile_id} value={patient.id || patient.profile_id}>{patient.full_name || patient.name || patient.email || patient.id}</option>)}
            </select>
          </Field>
          {patientsError && <p className="form-error">{patientsError}</p>}
          <Field label="Appointment ID (optional)"><input name="appointment_id" value={requestForm.appointment_id} onChange={updateRequestForm} /></Field>
          <Field label="Test requested"><input name="test_name" value={requestForm.test_name} onChange={updateRequestForm} placeholder="e.g. Full blood count" required /></Field>
          <Field label="Priority">
            <select name="priority" value={requestForm.priority} onChange={updateRequestForm}>
              <option value="normal">Normal</option><option value="urgent">Urgent</option><option value="stat">STAT</option>
            </select>
          </Field>
          <Field label="Clinical notes"><textarea name="clinical_notes" value={requestForm.clinical_notes} onChange={updateRequestForm} rows="3" /></Field>
          {formError && <p className="form-error">{formError}</p>}
          <FormActions onCancel={() => setFormOpen(false)} submitting={submitting} label="Submit test request" />
        </form>
      )}

      {resultOpen && canProcess && (
        <form className="module-form" onSubmit={submitResult}>
          <h2>Record laboratory result</h2>
          <p><strong>Patient:</strong> {selectedRequest ? patientLabel(selectedRequest) : "—"}</p>
          <p><strong>Test:</strong> {selectedRequest?.test_name || selectedRequest?.test_type || "—"}</p>
          <Field label="Result"><textarea value={resultForm.result} onChange={(event) => setResultForm((current) => ({ ...current, result: event.target.value }))} rows="4" required /></Field>
          <Field label="Interpretation"><textarea value={resultForm.interpretation} onChange={(event) => setResultForm((current) => ({ ...current, interpretation: event.target.value }))} rows="3" /></Field>
          <Field label="Additional notes"><textarea value={resultForm.notes} onChange={(event) => setResultForm((current) => ({ ...current, notes: event.target.value }))} rows="2" /></Field>
          {formError && <p className="form-error">{formError}</p>}
          <FormActions onCancel={() => { setResultOpen(false); setSelectedRequest(null); }} submitting={submitting} label="Save result" />
        </form>
      )}

      <Panel title="Laboratory requests" action="Refresh" onAction={load}>
        <StateMessage loading={loading} error={error} onRetry={load}>
          <Table data={requests} emptyMessage="No laboratory requests found." columns={[
            { key: "patient", label: "Patient", render: patientLabel },
            { key: "test_name", label: "Test", render: (row) => row.test_name || row.test_type || "—" },
            { key: "priority", label: "Priority", render: (row) => statusLabel(row.priority || "normal") },
            { key: "created_at", label: "Requested", render: (row) => dateLabel(row.created_at) },
            { key: "status", label: "Status", render: (row) => <StatusPill value={row.status} /> },
            { key: "action", label: "Action", render: (row) => canProcess && !completedStatuses.includes(normalizedStatus(row.status)) ? <button type="button" className="primary-button small-button" onClick={() => openResultForm(row)}>Record result</button> : "—" }
          ]} />
        </StateMessage>
      </Panel>

      <Panel title="Laboratory results" action="Refresh" onAction={loadResults}>
        <StateMessage loading={resultsLoading} error={resultsError} onRetry={loadResults}>
          <Table data={laboratoryResults} emptyMessage="No laboratory results recorded." columns={[
            { key: "patient", label: "Patient", render: patientLabel },
            { key: "test_name", label: "Test", render: (row) => row.test_name || row.request?.test_name || row.request?.test_type || "—" },
            { key: "result", label: "Result", render: (row) => row.result || row.result_value || "—" },
            { key: "interpretation", label: "Interpretation" },
            { key: "created_at", label: "Recorded", render: (row) => dateLabel(row.created_at || row.recorded_at) }
          ]} />
        </StateMessage>
      </Panel>
    </section>
  );
}

/* =========================================================
   BILLING AND PAYMENTS
========================================================= */

export function BillingModule() {
  const { role } = useAuth();
  const normalizedRole = normalizedStatus(role);
  const canManage = BILLING_ROLES.includes(normalizedRole);
  const canPay = normalizedRole === "patient";

  const invoiceEndpoint = canPay ? ENDPOINTS.myInvoices : ENDPOINTS.invoices;
  const invoicesResource = useRemoteList(invoiceEndpoint, ["invoices"]);
  const paymentsResource = useRemoteList(
    canPay ? ENDPOINTS.patientPayments : ENDPOINTS.paymentHistory,
    ["payments", "transactions"]
  );
  const { data: invoices, loading, error, load } = invoicesResource;
  const { data: payments, loading: paymentsLoading, error: paymentsError, load: loadPayments } = paymentsResource;
  const { patients } = usePatients(canPay ? "/api/patients/mine" : ENDPOINTS.patients);

  const [outstanding, setOutstanding] = useState([]);
  const [outstandingLoading, setOutstandingLoading] = useState(true);
  const [outstandingError, setOutstandingError] = useState("");
  const [outstandingTotal, setOutstandingTotal] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [paymentPhone, setPaymentPhone] = useState("");
  const [paymentBusyId, setPaymentBusyId] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [paymentMessage, setPaymentMessage] = useState("");
  const [pendingPaymentIds, setPendingPaymentIds] = useState({});
  const [pendingCashPaymentIds, setPendingCashPaymentIds] = useState({});
  const [form, setForm] = useState({
    patient_id: "",
    due_date: "",
    items: [{ description: "", quantity: "1", unit_price: "" }]
  });

  const loadOutstanding = useCallback(async () => {
    setOutstandingLoading(true);
    setOutstandingError("");
    try {
      const response = await apiRequest(ENDPOINTS.outstanding);
      const rows = rowsOf(response, ["outstanding", "invoices"]);
      setOutstanding(rows);
      const payload = response?.data ?? response;
      const total = payload?.total_outstanding ?? payload?.summary?.total_outstanding;
      setOutstandingTotal(total === undefined || total === null ? null : Number(total));
    } catch (err) {
      setOutstandingError(getError(err, "Unable to load outstanding balances."));
    } finally {
      setOutstandingLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOutstanding();
  }, [loadOutstanding]);

  const refreshBilling = useCallback(async () => {
    await Promise.all([load(), loadOutstanding(), loadPayments()]);
  }, [load, loadOutstanding, loadPayments]);

  const updateForm = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const updateInvoiceItem = (index, event) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, [event.target.name]: event.target.value } : item)
    }));
  };

  const addInvoiceItem = () => setForm((current) => ({
    ...current,
    items: [...current.items, { description: "", quantity: "1", unit_price: "" }]
  }));

  const removeInvoiceItem = (index) => setForm((current) => ({
    ...current,
    items: current.items.length > 1 ? current.items.filter((_, itemIndex) => itemIndex !== index) : current.items
  }));

  const invoiceTotal = form.items.reduce((total, item) => total + Number(item.quantity || 0) * Number(item.unit_price || 0), 0);

  const createInvoice = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.patient_id) {
      setFormError("Select a patient before creating an invoice.");
      return;
    }
    if (form.items.some((item) =>
      !item.description.trim() ||
      !Number.isFinite(Number(item.quantity)) ||
      Number(item.quantity) <= 0 ||
      item.unit_price === "" ||
      !Number.isFinite(Number(item.unit_price)) ||
      Number(item.unit_price) < 0
    )) {
      setFormError("Complete every invoice item with a valid description, quantity and price.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest(ENDPOINTS.invoices, {
        method: "POST",
        body: {
          patient_id: form.patient_id,
          due_date: form.due_date || null,
          items: form.items.map((item) => ({
            description: item.description.trim(),
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price)
          }))
        }
      });
      setForm({ patient_id: "", due_date: "", items: [{ description: "", quantity: "1", unit_price: "" }] });
      setFormOpen(false);
      await refreshBilling();
    } catch (err) {
      setFormError(getError(err, "Unable to create invoice."));
    } finally {
      setSubmitting(false);
    }
  };

  const initiateMpesa = async (invoice) => {
    if (!invoice?.id) return;
    setPaymentError("");
    setPaymentMessage("");

    const balance = getInvoiceBalance(invoice);
    const status = normalizedStatus(invoice.invoice_status || invoice.status);
    if (balance <= 0 || ["paid", "cancelled", "void"].includes(status)) {
      setPaymentError("This invoice has no payable balance.");
      return;
    }

    const normalizedPhone = normalizeKenyanPhone(paymentPhone);
    if (!normalizedPhone) {
      setPaymentError("Enter a valid Kenyan Safaricom number, for example 0712345678 or 254712345678.");
      return;
    }

    setPaymentBusyId(String(invoice.id));
    try {
      if (canPay) {
        let paymentId = pendingPaymentIds[invoice.id];

        // A network failure before provider response can safely reuse the
        // pending payment. A provider-confirmed failed/cancelled/expired
        // attempt needs a fresh payment attempt for the same invoice.
        if (paymentId) {
          const previousAttempt = payments.find((item) =>
            String(item.id || item.payment_id) === String(paymentId)
          );
          const previousStatus = normalizedStatus(
            previousAttempt?.payment_status ||
            previousAttempt?.status ||
            previousAttempt?.transaction_status
          );

          if (["failed", "cancelled", "expired", "reversed"].includes(previousStatus)) {
            paymentId = "";
            setPendingPaymentIds((current) => {
              const next = { ...current };
              delete next[invoice.id];
              return next;
            });
          }
        }

        // Reuse an existing payment record when an STK request is retried
        // without a provider-confirmed terminal failure.
        if (!paymentId) {
          const paymentResponse = await apiRequest(ENDPOINTS.patientPayments, {
            method: "POST",
            body: { invoice_id: invoice.id, method: "mpesa" }
          });
          const payment = getPayment(paymentResponse);
          paymentId = payment?.id || payment?.payment_id || paymentResponse?.payment_id;

          if (!paymentId) {
            throw new Error("The payment record was not returned. Refresh billing before trying again.");
          }

          setPendingPaymentIds((current) => ({ ...current, [invoice.id]: paymentId }));
        }

        await apiRequest(`${ENDPOINTS.patientPayments}/${encodeURIComponent(paymentId)}/mpesa/stk-push`, {
          method: "POST",
          body: { phone_number: normalizedPhone }
        });
      } else {
        // Hospital staff create a payment against the selected invoice,
        // then initiate STK Push against that payment's ID. This uses the
        // existing staff payment endpoints and does not settle the invoice.
        let paymentId = pendingPaymentIds[invoice.id];

        if (paymentId) {
          const previousAttempt = payments.find((item) =>
            String(item.id || item.payment_id) === String(paymentId)
          );
          const previousStatus = normalizedStatus(
            previousAttempt?.payment_status ||
            previousAttempt?.status ||
            previousAttempt?.transaction_status
          );

          if (["failed", "cancelled", "expired", "reversed"].includes(previousStatus)) {
            paymentId = "";
            setPendingPaymentIds((current) => {
              const next = { ...current };
              delete next[invoice.id];
              return next;
            });
          }
        }

        if (!paymentId) {
          const existingPendingPayment = payments.find((item) => {
            const itemInvoiceId = item.invoice_id || item.invoice?.id;
            const itemStatus = normalizedStatus(
              item.payment_status || item.status
            );

            return (
              String(itemInvoiceId) === String(invoice.id) &&
              normalizedStatus(item.payment_method || item.method) === "mpesa" &&
              ["pending", "processing"].includes(itemStatus)
            );
          });

          paymentId = existingPendingPayment?.id ||
            existingPendingPayment?.payment_id ||
            "";
        }

        if (!paymentId) {
          const paymentResponse = await apiRequest("/api/payments", {
            method: "POST",
            body: {
              invoice_id: invoice.id,
              payment_method: "mpesa"
            }
          });

          const payment = getPayment(paymentResponse);
          paymentId = payment?.id ||
            payment?.payment_id ||
            paymentResponse?.payment_id;

          if (!paymentId) {
            throw new Error(
              "The payment record was not returned. Refresh billing before trying again."
            );
          }
        }

        setPendingPaymentIds((current) => ({
          ...current,
          [invoice.id]: paymentId
        }));

        await apiRequest(
          `/api/payments/${encodeURIComponent(paymentId)}/mpesa/stk-push`,
          {
            method: "POST",
            body: { phone_number: normalizedPhone }
          }
        );
      }

      setPaymentMessage("M-Pesa prompt submitted. The invoice remains outstanding until Afya Smart verifies a successful provider callback.");
      setPaymentPhone("");
    } catch (err) {
      setPaymentError(`${getError(err, "Unable to initiate M-Pesa payment.")} Any unpaid invoice balance remains outstanding.`);
    } finally {
      setPaymentBusyId("");
      await refreshBilling();
    }
  };

  const confirmCash = async (invoice) => {
    if (!invoice?.id || getInvoiceBalance(invoice) <= 0) return;
    const confirmed = window.confirm("Confirm that the cash has physically been received by an authorized staff member? This action must only be used after receiving the money.");
    if (!confirmed) return;

    setPaymentError("");
    setPaymentMessage("");
    setPaymentBusyId(String(invoice.id));
    try {
      // Create or reuse a pending cash payment for this invoice. The backend
      // calculates the amount; the browser never chooses the settlement value.
      let paymentId = pendingCashPaymentIds[invoice.id];

      if (!paymentId) {
        const existingPendingCash = payments.find((item) => {
          const itemInvoiceId = item.invoice_id || item.invoice?.id;
          const itemStatus = normalizedStatus(
            item.payment_status || item.status
          );

          return (
            String(itemInvoiceId) === String(invoice.id) &&
            normalizedStatus(item.payment_method || item.method) === "cash" &&
            itemStatus === "pending"
          );
        });

        paymentId = existingPendingCash?.id ||
          existingPendingCash?.payment_id ||
          "";
      }

      if (!paymentId) {
        const paymentResponse = await apiRequest("/api/payments", {
          method: "POST",
          body: {
            invoice_id: invoice.id,
            payment_method: "cash"
          }
        });

        const payment = getPayment(paymentResponse);
        paymentId = payment?.id ||
          payment?.payment_id ||
          paymentResponse?.payment_id;

        if (!paymentId) {
          throw new Error(
            "The cash payment record was not returned. Refresh billing before trying again."
          );
        }
      }

      setPendingCashPaymentIds((current) => ({
        ...current,
        [invoice.id]: paymentId
      }));

      // The backend route requires the payment ID in the URL.
      await apiRequest(
        `/api/payments/${encodeURIComponent(paymentId)}/cash/confirm`,
        {
          method: "POST",
          body: {}
        }
      );

      setPendingCashPaymentIds((current) => {
        const next = { ...current };
        delete next[invoice.id];
        return next;
      });

      setPaymentMessage("Cash confirmation submitted. The invoice status will update after the server records the receipt.");
    } catch (err) {
      setPaymentError(getError(err, "Unable to confirm cash payment. The invoice balance has not been changed."));
    } finally {
      setPaymentBusyId("");
      await refreshBilling();
    }
  };

  const calculatedOutstanding = outstanding.reduce((sum, item) => sum + getInvoiceBalance(item), 0);
  const displayedOutstanding = outstandingTotal !== null ? outstandingTotal : calculatedOutstanding;

  return (
    <section className="module-page">
      <Header
        title="Billing and payments"
        description={canPay ? "View invoices, track outstanding balances and make secure payments." : "Create invoices, monitor balances and record verified payment activity."}
        action={canManage ? "Create invoice" : null}
        onAction={() => { setFormError(""); setFormOpen((value) => !value); }}
      />

      {(paymentError || paymentMessage) && (
        <div className={`module-state ${paymentError ? "module-error" : ""}`}>
          {paymentError || paymentMessage}
        </div>
      )}

      {formOpen && canManage && (
        <form className="module-form" onSubmit={createInvoice}>
          <h2>Create patient invoice</h2>
          <Field label="Patient">
            <select name="patient_id" value={form.patient_id} onChange={updateForm} required>
              <option value="">Select patient</option>
              {patients.map((patient) => (
                <option key={patient.id || patient.profile_id} value={patient.id || patient.profile_id}>
                  {patient.full_name || patient.name || patient.email || patient.id}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Due date"><input type="date" name="due_date" min={localDate()} value={form.due_date} onChange={updateForm} /></Field>

          <div className="module-panel-heading">
            <h2>Invoice items</h2>
            <button type="button" className="secondary-button" onClick={addInvoiceItem}>Add item</button>
          </div>

          {form.items.map((item, index) => (
            <div className="module-nested-form" key={index}>
              <div className="module-panel-heading">
                <h3>Item {index + 1}</h3>
                {form.items.length > 1 && <button type="button" className="text-button danger-text" onClick={() => removeInvoiceItem(index)}>Remove</button>}
              </div>
              <div className="module-form-grid">
                <Field label="Description"><input name="description" value={item.description} onChange={(event) => updateInvoiceItem(index, event)} required /></Field>
                <Field label="Quantity"><input type="number" min="0.01" step="0.01" name="quantity" value={item.quantity} onChange={(event) => updateInvoiceItem(index, event)} required /></Field>
                <Field label="Unit price (KES)"><input type="number" min="0" step="0.01" name="unit_price" value={item.unit_price} onChange={(event) => updateInvoiceItem(index, event)} required /></Field>
              </div>
            </div>
          ))}

          <div className="invoice-total"><span>Estimated invoice total</span><strong>{money(invoiceTotal)}</strong></div>
          <p className="module-help">The displayed estimate is for staff review. The backend recalculates and validates the invoice total before saving.</p>
          {formError && <p className="form-error">{formError}</p>}
          <FormActions onCancel={() => setFormOpen(false)} submitting={submitting} label="Create invoice" />
        </form>
      )}

      <div className="module-stats-grid">
        <div className="module-stat-card"><span>Invoices loaded</span><strong>{invoices.length}</strong></div>
        <div className="module-stat-card"><span>Outstanding accounts</span><strong>{outstanding.length}</strong></div>
        <div className="module-stat-card"><span>Outstanding balance</span><strong>{money(displayedOutstanding)}</strong></div>
      </div>

      <Panel title="Invoices" action="Refresh" onAction={refreshBilling}>
        <StateMessage loading={loading} error={error} onRetry={refreshBilling}>
          <Table data={invoices} emptyMessage="No invoices found." columns={[
            { key: "invoice_number", label: "Invoice" },
            { key: "patient", label: "Patient", render: patientLabel },
            { key: "total_amount", label: "Total", render: (row) => money(row.total_amount ?? row.total ?? 0, row.currency || "KES") },
            { key: "balance_due", label: "Balance", render: (row) => money(getInvoiceBalance(row), row.currency || "KES") },
            { key: "invoice_status", label: "Status", render: (row) => <StatusPill value={row.invoice_status || row.status} /> },
            {
              key: "payment_actions",
              label: "Payment actions",
              render: (row) => {
                const balance = getInvoiceBalance(row);
                const status = normalizedStatus(row.invoice_status || row.status);
                const payable = balance > 0 && !["paid", "cancelled", "void"].includes(status);
                if (!payable || (!canManage && !canPay)) return "—";

                return (
                  <div className="table-actions">
                    <button type="button" className="primary-button small-button" disabled={paymentBusyId === String(row.id)} onClick={() => initiateMpesa(row)}>
                      {paymentBusyId === String(row.id) ? "Processing..." : "M-Pesa"}
                    </button>
                    {canManage && <button type="button" className="secondary-button small-button" disabled={paymentBusyId === String(row.id)} onClick={() => confirmCash(row)}>Cash received</button>}
                  </div>
                );
              }
            }
          ]} />
        </StateMessage>
        {(canPay || canManage) && invoices.some((invoice) => getInvoiceBalance(invoice) > 0) && (
          <div className="module-nested-form">
            <Field label={canManage ? "Patient's M-Pesa phone number" : "M-Pesa phone number"}>
              <input
                type="tel"
                value={paymentPhone}
                onChange={(event) => setPaymentPhone(event.target.value)}
                placeholder="0712345678 or 254712345678"
                autoComplete="tel"
                inputMode="tel"
              />
            </Field>
            <p className="module-help">
              Select M-Pesa on the invoice row after entering the {canManage ? "patient's" : "your"} number.
              A payment prompt is not proof of payment. The invoice balance changes only after a verified successful callback.
            </p>
          </div>
        )}
      </Panel>

      <Panel title="Outstanding balances" action="Refresh" onAction={loadOutstanding}>
        <StateMessage loading={outstandingLoading} error={outstandingError} onRetry={loadOutstanding}>
          <Table data={outstanding} emptyMessage="No outstanding balances found." columns={[
            { key: "patient", label: "Patient", render: patientLabel },
            { key: "invoice_number", label: "Invoice" },
            { key: "balance_due", label: "Outstanding", render: (row) => money(getInvoiceBalance(row), row.currency || "KES") },
            { key: "due_date", label: "Due date", render: (row) => dateLabel(row.due_date) }
          ]} />
        </StateMessage>
      </Panel>

      <Panel title={canPay ? "Your payment activity" : "Payment activity"} action="Refresh" onAction={loadPayments}>
        <StateMessage loading={paymentsLoading} error={paymentsError} onRetry={loadPayments}>
          <Table data={payments} emptyMessage="No payment activity found." columns={[
            { key: "payment_reference", label: "Payment reference", render: (row) => row.payment_reference || row.transaction_reference || row.id || "—" },
            { key: "invoice_number", label: "Invoice", render: (row) => row.invoice_number || row.invoice?.invoice_number || row.invoice_id || "—" },
            { key: "amount", label: "Amount", render: (row) => money(row.amount ?? row.amount_paid ?? 0, row.currency || "KES") },
            { key: "method", label: "Method", render: (row) => statusLabel(row.method || row.payment_method || "—") },
            { key: "status", label: "Status", render: (row) => <StatusPill value={row.payment_status || row.status || row.transaction_status} /> },
            { key: "created_at", label: "Date", render: (row) => dateLabel(row.created_at || row.initiated_at) }
          ]} />
        </StateMessage>
      </Panel>
    </section>
  );
}
