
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

  const isDoctor =
    normalizedStatus(role) === "doctor";

  const prescriptionsResource = useRemoteList(
    ENDPOINTS.prescriptions,
    ["prescriptions"]
  );

  const recordsResource = useRemoteList(
    ENDPOINTS.medicalRecords,
    ["medical_records", "records"]
  );

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    medical_record_id: "",
    pharmacy_id: "",
    notes: "",
    items: [emptyMedicine()]
  });

  const finalizedRecords = useMemo(
    () =>
      recordsResource.data.filter(record =>
        normalizedStatus(record.record_status) === "finalized" &&
        record.appointment_id
      ),
    [recordsResource.data]
  );

  const updateForm = event => {
    const { name, value } = event.target;

    setForm(current => ({
      ...current,
      [name]: value
    }));
  };

  const updateMedicine = (index, field, value) => {
    setForm(current => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    }));
  };

  const addMedicine = () => {
    setForm(current => ({
      ...current,
      items: [...current.items, emptyMedicine()]
    }));
  };

  const removeMedicine = index => {
    setForm(current => ({
      ...current,
      items: current.items.filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));
  };

  const submitPrescription = async event => {
    event.preventDefault();

    if (!form.medical_record_id) {
      setError("Select a finalized medical record.");
      return;
    }

    if (!form.items.length) {
      setError("Add at least one medication.");
      return;
    }

    setError("");
    setSaving(true);

    try {
      const selectedRecord = finalizedRecords.find(
        record =>
          String(record.id) === String(form.medical_record_id)
      );

      if (!selectedRecord) {
        throw new Error(
          "The selected medical record is no longer available. Refresh and try again."
        );
      }

      const payload = {
        medical_record_id: form.medical_record_id,
        patient_id: selectedRecord.patient_id,
        appointment_id: selectedRecord.appointment_id,
        pharmacy_id: form.pharmacy_id || null,
        notes: form.notes,
        items: form.items.map(item => ({
          medicine_name: item.medicine_name,
          strength: item.strength,
          dosage: item.dosage,
          route: item.route,
          frequency: item.frequency,
          duration_days: Number(item.duration_days),
          quantity: Number(item.quantity),
          instructions: item.instructions
        }))
      };

      await apiRequest(ENDPOINTS.prescriptions, {
        method: "POST",
        body: payload
      });

      setForm({
        medical_record_id: "",
        pharmacy_id: "",
        notes: "",
        items: [emptyMedicine()]
      });

      setFormOpen(false);

      await prescriptionsResource.load();
    } catch (err) {
      setError(getError(err, "Unable to create prescription."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="module-page">
      <Header
        title="Prescriptions"
        description="Create prescriptions from finalized medical records, issue them and track their pharmacy status."
        action="Refresh"
        onAction={() => {
          prescriptionsResource.load();
          recordsResource.load();
        }}
      />

      {isDoctor && (
        <Panel
          title="New prescription"
          action={formOpen ? "Close" : "Create prescription"}
          onAction={() => {
            setFormOpen(value => !value);
            setError("");
          }}
        >
          {formOpen && (
            <form
              className="module-form"
              onSubmit={submitPrescription}
            >
              <Field label="Finalized medical record">
                <select
                  name="medical_record_id"
                  value={form.medical_record_id}
                  onChange={updateForm}
                  required
                >
                  <option value="">
                    Select finalized medical record
                  </option>

                  {finalizedRecords.map(record => (
                    <option key={record.id} value={record.id}>
                      {patientLabel(record)} · {record.diagnosis || "Consultation"}
                    </option>
                  ))}
                </select>
              </Field>

              {recordsResource.loading ? (
                <p>Loading medical records...</p>
              ) : finalizedRecords.length === 0 ? (
                <p className="module-help">
                  No finalized medical records are available.
                  Finalize a medical record linked to an appointment before prescribing.
                </p>
              ) : null}

              <Field label="Pharmacy ID">
                <input
                  name="pharmacy_id"
                  value={form.pharmacy_id}
                  onChange={updateForm}
                  placeholder="Optional pharmacy ID"
                />
              </Field>

              <Field label="Prescription notes">
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={updateForm}
                  rows={3}
                />
              </Field>

              {form.items.map((item, index) => (
                <div className="module-panel" key={index}>
                  <h3>Medication {index + 1}</h3>

                  <div className="module-form-grid">
                    <Field label="Medicine name">
                      <input
                        value={item.medicine_name}
                        onChange={event =>
                          updateMedicine(index, "medicine_name", event.target.value)
                        }
                        required
                      />
                    </Field>

                    <Field label="Strength">
                      <input
                        value={item.strength}
                        onChange={event =>
                          updateMedicine(index, "strength", event.target.value)
                        }
                      />
                    </Field>

                    <Field label="Dosage">
                      <input
                        value={item.dosage}
                        onChange={event =>
                          updateMedicine(index, "dosage", event.target.value)
                        }
                        required
                      />
                    </Field>

                    <Field label="Route">
                      <select
                        value={item.route}
                        onChange={event =>
                          updateMedicine(index, "route", event.target.value)
                        }
                      >
                        <option value="oral">Oral</option>
                        <option value="topical">Topical</option>
                        <option value="injection">Injection</option>
                        <option value="inhalation">Inhalation</option>
                        <option value="other">Other</option>
                      </select>
                    </Field>

                    <Field label="Frequency">
                      <input
                        value={item.frequency}
                        onChange={event =>
                          updateMedicine(index, "frequency", event.target.value)
                        }
                        required
                      />
                    </Field>

                    <Field label="Duration (days)">
                      <input
                        type="number"
                        min="1"
                        value={item.duration_days}
                        onChange={event =>
                          updateMedicine(index, "duration_days", event.target.value)
                        }
                        required
                      />
                    </Field>

                    <Field label="Quantity">
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={event =>
                          updateMedicine(index, "quantity", event.target.value)
                        }
                        required
                      />
                    </Field>

                    <Field label="Instructions">
                      <textarea
                        value={item.instructions}
                        onChange={event =>
                          updateMedicine(index, "instructions", event.target.value)
                        }
                        rows={2}
                      />
                    </Field>
                  </div>

                  {form.items.length > 1 && (
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => removeMedicine(index)}
                    >
                      Remove medication
                    </button>
                  )}
                </div>
              ))}

              <button
                type="button"
                className="secondary-button"
                onClick={addMedicine}
              >
                Add another medication
              </button>

              {error && (
                <p className="form-error">{error}</p>
              )}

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
            emptyMessage="No prescriptions found."
            columns={[
              {
                key: "prescription_number",
                label: "Prescription"
              },
              {
                key: "patient",
                label: "Patient",
                render: patientLabel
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
                  <StatusPill value={row.status || row.prescription_status} />
                )
              },
              {
                key: "pharmacy_status",
                label: "Pharmacy status",
                render: row => (
                  <StatusPill value={row.pharmacy_status || "pending"} />
                )
              }
            ]}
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

  const canManagePharmacy = [
    "pharmacist",
    "pharmacy",
    "pharmacy_staff",
    "pharmacy_manager",
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  const resources = {
    medicines: useRemoteList(ENDPOINTS.pharmacyMedicines, ["medicines"]),
    suppliers: useRemoteList(ENDPOINTS.pharmacySuppliers, ["suppliers"]),
    stock: useRemoteList(ENDPOINTS.pharmacyStock, ["stock", "items"]),
    batches: useRemoteList(ENDPOINTS.pharmacyBatches, ["batches"]),
    movements: useRemoteList(ENDPOINTS.pharmacyMovements, ["movements"]),
    lowStock: useRemoteList(ENDPOINTS.pharmacyLowStock, ["alerts", "items"]),
    expiring: useRemoteList(ENDPOINTS.pharmacyExpiring, ["alerts", "batches"]),
    expired: useRemoteList(ENDPOINTS.pharmacyExpired, ["alerts", "batches"])
  };

  const [activeTab, setActiveTab] = useState("stock");

  const [medicineFormOpen, setMedicineFormOpen] = useState(false);
  const [stockFormOpen, setStockFormOpen] = useState(false);

  const [savingMedicine, setSavingMedicine] = useState(false);
  const [receivingStock, setReceivingStock] = useState(false);

  const [formError, setFormError] = useState("");
  const [formMessage, setFormMessage] = useState("");

  const [medicineForm, setMedicineForm] = useState({
    medicine_code: "",
    medicine_name: "",
    generic_name: "",
    brand_name: "",
    strength: "",
    dosage_form: "",
    route: "oral",
    unit_of_measure: "unit",
    reorder_level: "0",
    description: ""
  });

  const [stockForm, setStockForm] = useState({
    medicine_id: "",
    supplier_id: "",
    batch_number: "",
    quantity: "1",
    unit_cost: "",
    selling_price: "",
    expiry_date: "",
    notes: ""
  });

  const tabs = [
    ["stock", "Stock"],
    ["medicines", "Medicines"],
    ["batches", "Batches"],
    ["suppliers", "Suppliers"],
    ["movements", "Movements"],
    ["lowStock", "Low stock"],
    ["expiring", "Expiring"],
    ["expired", "Expired"]
  ];

  const current = resources[activeTab];

  const updateMedicineForm = event => {
    const { name, value } = event.target;

    setMedicineForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  const updateStockForm = event => {
    const { name, value } = event.target;

    setStockForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  const resetMedicineForm = () => {
    setMedicineForm({
      medicine_code: "",
      medicine_name: "",
      generic_name: "",
      brand_name: "",
      strength: "",
      dosage_form: "",
      route: "oral",
      unit_of_measure: "unit",
      reorder_level: "0",
      description: ""
    });
  };

  const resetStockForm = () => {
    setStockForm({
      medicine_id: "",
      supplier_id: "",
      batch_number: "",
      quantity: "1",
      unit_cost: "",
      selling_price: "",
      expiry_date: "",
      notes: ""
    });
  };

  /*
   * Refresh related inventory resources after a successful
   * medicine creation or stock receipt.
   */
  const refreshInventory = async () => {
    await Promise.all([
      resources.medicines.load(),
      resources.stock.load(),
      resources.batches.load(),
      resources.movements.load(),
      resources.lowStock.load(),
      resources.expiring.load(),
      resources.expired.load()
    ]);
  };

  /* -------------------------------------------------------
     CREATE MEDICINE
     
     POST /api/pharmacy/medicines

     Required:
       medicine_code
       medicine_name

     Optional:
       generic_name
       brand_name
       strength
       dosage_form
       route
       unit_of_measure
       reorder_level
       description
  ------------------------------------------------------- */

  const createMedicine = async event => {
    event.preventDefault();

    setFormError("");
    setFormMessage("");

    if (!canManagePharmacy) {
      setFormError(
        "Your account is not authorised to manage pharmacy inventory."
      );
      return;
    }

    if (
      !medicineForm.medicine_code.trim() ||
      !medicineForm.medicine_name.trim()
    ) {
      setFormError(
        "Medicine code and medicine name are required."
      );
      return;
    }

    const reorderLevel = Number(
      medicineForm.reorder_level
    );

    if (
      !Number.isFinite(reorderLevel) ||
      reorderLevel < 0
    ) {
      setFormError(
        "Enter a valid reorder level."
      );
      return;
    }

    setSavingMedicine(true);

    try {
      const payload = {
        medicine_code: medicineForm.medicine_code.trim(),
        medicine_name: medicineForm.medicine_name.trim(),
        generic_name: medicineForm.generic_name.trim() || null,
        brand_name: medicineForm.brand_name.trim() || null,
        strength: medicineForm.strength.trim() || null,
        dosage_form: medicineForm.dosage_form.trim() || null,
        route: medicineForm.route,
        unit_of_measure: medicineForm.unit_of_measure,
        reorder_level: reorderLevel,
        description: medicineForm.description.trim() || null
      };

      await apiRequest(
        ENDPOINTS.pharmacyCreateMedicine,
        {
          method: "POST",
          body: payload
        }
      );

      resetMedicineForm();
      setMedicineFormOpen(false);
      setFormMessage(
        "Medicine created successfully. You can now receive stock for it."
      );

      await refreshInventory();

      setActiveTab("medicines");
    } catch (error) {
      setFormError(
        getError(
          error,
          "Unable to create medicine. Check the medicine code and try again."
        )
      );
    } finally {
      setSavingMedicine(false);
    }
  };

  /* -------------------------------------------------------
     RECEIVE NEW STOCK

     POST /api/pharmacy/stock/receive

     Required:
       medicine_id
       quantity
       unit_cost
       selling_price
       batch_number

     Optional:
       expiry_date
       supplier_id
       notes

     The backend resolves the authenticated staff
     membership and records the stock receipt.
  ------------------------------------------------------- */

  const receiveStock = async event => {
    event.preventDefault();

    setFormError("");
    setFormMessage("");

    if (!canManagePharmacy) {
      setFormError(
        "Your account is not authorised to receive pharmacy stock."
      );
      return;
    }

    if (!stockForm.medicine_id) {
      setFormError("Select a medicine.");
      return;
    }

    if (!stockForm.batch_number.trim()) {
      setFormError("Enter the batch number.");
      return;
    }

    const quantity = Number(stockForm.quantity);
    const unitCost = Number(stockForm.unit_cost);
    const sellingPrice = Number(stockForm.selling_price);

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0
    ) {
      setFormError("Quantity must be greater than zero.");
      return;
    }

    if (
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      setFormError("Enter a valid purchase cost.");
      return;
    }

    if (
      !Number.isFinite(sellingPrice) ||
      sellingPrice < 0
    ) {
      setFormError("Enter a valid selling price.");
      return;
    }

    if (
      stockForm.expiry_date &&
      stockForm.expiry_date < localDate()
    ) {
      setFormError(
        "The expiry date cannot be in the past."
      );
      return;
    }

    setReceivingStock(true);

    try {
      const payload = {
        medicine_id: stockForm.medicine_id,
        quantity,
        unit_cost: unitCost,
        selling_price: sellingPrice,
        batch_number: stockForm.batch_number.trim(),
        expiry_date: stockForm.expiry_date || null,
        supplier_id: stockForm.supplier_id || null,
        notes: stockForm.notes.trim() || null
      };

      await apiRequest(
        ENDPOINTS.pharmacyReceiveStock,
        {
          method: "POST",
          body: payload
        }
      );

      resetStockForm();
      setStockFormOpen(false);

      setFormMessage(
        "Stock received successfully. Inventory and batch records have been refreshed."
      );

      await refreshInventory();

      setActiveTab("stock");
    } catch (error) {
      setFormError(
        getError(
          error,
          "Unable to receive stock. No successful stock receipt was confirmed."
        )
      );
    } finally {
      setReceivingStock(false);
    }
  };

  /* -------------------------------------------------------
     TABLE COLUMNS
  ------------------------------------------------------- */

  const columns = useMemo(() => {
    if (activeTab === "medicines") {
      return [
        {
          key: "medicine_code",
          label: "Code"
        },
        {
          key: "medicine_name",
          label: "Medicine",
          render: row => row.medicine_name || row.name || "—"
        },
        {
          key: "generic_name",
          label: "Generic name"
        },
        {
          key: "strength",
          label: "Strength"
        },
        {
          key: "dosage_form",
          label: "Form"
        },
        {
          key: "status",
          label: "Status",
          render: row => (
            <StatusPill
              value={
                row.status ||
                (row.is_active === false ? "inactive" : "active")
              }
            />
          )
        }
      ];
    }

    if (activeTab === "suppliers") {
      return [
        {
          key: "supplier_name",
          label: "Supplier",
          render: row => row.supplier_name || row.name || "—"
        },
        { key: "phone", label: "Phone" },
        { key: "email", label: "Email" },
        {
          key: "status",
          label: "Status",
          render: row => <StatusPill value={row.status || "active"} />
        }
      ];
    }

    if (activeTab === "batches") {
      return [
        { key: "batch_number", label: "Batch" },
        {
          key: "medicine_name",
          label: "Medicine",
          render: row =>
            row.medicine_name ||
            row.medicine?.medicine_name ||
            "—"
        },
        { key: "quantity_remaining", label: "Remaining" },
        {
          key: "expiry_date",
          label: "Expiry",
          render: row => dateLabel(row.expiry_date)
        },
        {
          key: "status",
          label: "Status",
          render: row => <StatusPill value={row.status || "available"} />
        }
      ];
    }

    if (activeTab === "movements") {
      return [
        {
          key: "created_at",
          label: "Date",
          render: row => dateLabel(row.created_at)
        },
        {
          key: "medicine_name",
          label: "Medicine",
          render: row =>
            row.medicine_name ||
            row.medicine?.medicine_name ||
            "—"
        },
        {
          key: "movement_type",
          label: "Movement",
          render: row => statusLabel(row.movement_type)
        },
        { key: "quantity", label: "Quantity" },
        { key: "reference", label: "Reference" }
      ];
    }

    if (activeTab === "lowStock") {
      return [
        { key: "medicine_name", label: "Medicine" },
        { key: "quantity_available", label: "Available" },
        { key: "reorder_level", label: "Reorder level" },
        {
          key: "status",
          label: "Status",
          render: () => <StatusPill value="low_stock" />
        }
      ];
    }

    if (activeTab === "expiring" || activeTab === "expired") {
      return [
        { key: "batch_number", label: "Batch" },
        { key: "medicine_name", label: "Medicine" },
        {
          key: "expiry_date",
          label: "Expiry",
          render: row => dateLabel(row.expiry_date)
        },
        { key: "quantity_remaining", label: "Remaining" }
      ];
    }

    return [
      {
        key: "medicine_name",
        label: "Medicine",
        render: row =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "quantity_available",
        label: "Available",
        render: row =>
          row.quantity_available ??
          row.total_quantity ??
          row.quantity ??
          "—"
      },
      { key: "reorder_level", label: "Reorder level" },
      {
        key: "status",
        label: "Status",
        render: row => <StatusPill value={row.status || "available"} />
      }
    ];
  }, [activeTab]);

  const medicineOptions = resources.medicines.data.filter(
    medicine =>
      medicine.is_active !== false &&
      normalizedStatus(medicine.status) !== "inactive"
  );

  const supplierOptions = resources.suppliers.data.filter(
    supplier =>
      supplier.is_active !== false &&
      normalizedStatus(supplier.status) !== "inactive"
  );

  /* -------------------------------------------------------
     PHARMACY PAGE
  ------------------------------------------------------- */

  return (
    <section className="module-page">
      <Header
        title="Pharmacy"
        description="Manage medicine inventory, receive new stock, track batches, suppliers and stock movements."
        action="Refresh"
        onAction={refreshInventory}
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

      {/* -----------------------------------------------
          INVENTORY MANAGEMENT ACTIONS
      ----------------------------------------------- */}

      {canManagePharmacy && (
        <div className="module-actions">
          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setMedicineFormOpen(open => !open);
              setStockFormOpen(false);
              setFormError("");
              setFormMessage("");
            }}
          >
            {medicineFormOpen ? "Close medicine form" : "Add new medicine"}
          </button>

          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setStockFormOpen(open => !open);
              setMedicineFormOpen(false);
              setFormError("");
              setFormMessage("");
            }}
          >
            {stockFormOpen ? "Close stock form" : "Receive new stock"}
          </button>
        </div>
      )}

      {/* -----------------------------------------------
          CREATE MEDICINE FORM
      ----------------------------------------------- */}

      {canManagePharmacy && medicineFormOpen && (
        <Panel
          title="Register new medicine"
        >
          <form
            className="module-form"
            onSubmit={createMedicine}
          >
            <p className="module-help">
              Register the medicine in this hospital's pharmacy
              before receiving its stock.
            </p>

            <div className="module-form-grid">
              <Field label="Medicine code">
                <input
                  name="medicine_code"
                  value={medicineForm.medicine_code}
                  onChange={updateMedicineForm}
                  placeholder="e.g. MED-PAR-001"
                  required
                />
              </Field>

              <Field label="Medicine name">
                <input
                  name="medicine_name"
                  value={medicineForm.medicine_name}
                  onChange={updateMedicineForm}
                  placeholder="e.g. Paracetamol"
                  required
                />
              </Field>

              <Field label="Generic name">
                <input
                  name="generic_name"
                  value={medicineForm.generic_name}
                  onChange={updateMedicineForm}
                  placeholder="Generic name"
                />
              </Field>

              <Field label="Brand name">
                <input
                  name="brand_name"
                  value={medicineForm.brand_name}
                  onChange={updateMedicineForm}
                  placeholder="Brand name"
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
                <select
                  name="dosage_form"
                  value={medicineForm.dosage_form}
                  onChange={updateMedicineForm}
                >
                  <option value="">Select form</option>
                  <option value="tablet">Tablet</option>
                  <option value="capsule">Capsule</option>
                  <option value="syrup">Syrup</option>
                  <option value="suspension">Suspension</option>
                  <option value="injection">Injection</option>
                  <option value="cream">Cream</option>
                  <option value="ointment">Ointment</option>
                  <option value="drops">Drops</option>
                  <option value="inhaler">Inhaler</option>
                  <option value="other">Other</option>
                </select>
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
                  <option value="otic">Otic</option>
                  <option value="other">Other</option>
                </select>
              </Field>

              <Field label="Unit of measure">
                <select
                  name="unit_of_measure"
                  value={medicineForm.unit_of_measure}
                  onChange={updateMedicineForm}
                >
                  <option value="unit">Unit</option>
                  <option value="tablet">Tablet</option>
                  <option value="capsule">Capsule</option>
                  <option value="bottle">Bottle</option>
                  <option value="vial">Vial</option>
                  <option value="ampoule">Ampoule</option>
                  <option value="tube">Tube</option>
                  <option value="pack">Pack</option>
                  <option value="piece">Piece</option>
                </select>
              </Field>

              <Field label="Reorder level">
                <input
                  type="number"
                  name="reorder_level"
                  min="0"
                  step="1"
                  value={medicineForm.reorder_level}
                  onChange={updateMedicineForm}
                  required
                />
              </Field>
            </div>

            <Field label="Description">
              <textarea
                name="description"
                value={medicineForm.description}
                onChange={updateMedicineForm}
                rows={3}
                placeholder="Additional medicine information"
              />
            </Field>

            <FormActions
              submitting={savingMedicine}
              onCancel={() => {
                setMedicineFormOpen(false);
                setFormError("");
              }}
              label="Create medicine"
            />
          </form>
        </Panel>
      )}

      {/* -----------------------------------------------
          RECEIVE STOCK FORM
      ----------------------------------------------- */}

      {canManagePharmacy && stockFormOpen && (
        <Panel
          title="Receive new pharmacy stock"
        >
          <form
            className="module-form"
            onSubmit={receiveStock}
          >
            <p className="module-help">
              Record a stock receipt. Each receipt creates a
              traceable batch and stock movement.
            </p>

            {resources.medicines.loading ? (
              <p>Loading medicines...</p>
            ) : medicineOptions.length === 0 ? (
              <p className="module-help">
                No active medicines are registered. Add a medicine
                before receiving stock.
              </p>
            ) : null}

            <div className="module-form-grid">
              <Field label="Medicine">
                <select
                  name="medicine_id"
                  value={stockForm.medicine_id}
                  onChange={updateStockForm}
                  required
                >
                  <option value="">
                    Select medicine
                  </option>

                  {medicineOptions.map(medicine => (
                    <option
                      key={medicine.id}
                      value={medicine.id}
                    >
                      {medicine.medicine_name || medicine.name}
                      {medicine.strength
                        ? ` · ${medicine.strength}`
                        : ""}
                      {medicine.medicine_code
                        ? ` (${medicine.medicine_code})`
                        : ""}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Supplier">
                <select
                  name="supplier_id"
                  value={stockForm.supplier_id}
                  onChange={updateStockForm}
                >
                  <option value="">
                    No supplier selected
                  </option>

                  {supplierOptions.map(supplier => (
                    <option
                      key={supplier.id}
                      value={supplier.id}
                    >
                      {supplier.supplier_name ||
                        supplier.name ||
                        supplier.company_name ||
                        supplier.id}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Batch number">
                <input
                  name="batch_number"
                  value={stockForm.batch_number}
                  onChange={updateStockForm}
                  placeholder="e.g. BATCH-PAR-2026-001"
                  required
                />
              </Field>

              <Field label="Quantity received">
                <input
                  type="number"
                  name="quantity"
                  min="1"
                  step="1"
                  value={stockForm.quantity}
                  onChange={updateStockForm}
                  required
                />
              </Field>

              <Field label="Unit purchase cost (KES)">
                <input
                  type="number"
                  name="unit_cost"
                  min="0"
                  step="0.01"
                  value={stockForm.unit_cost}
                  onChange={updateStockForm}
                  placeholder="0.00"
                  required
                />
              </Field>

              <Field label="Unit selling price (KES)">
                <input
                  type="number"
                  name="selling_price"
                  min="0"
                  step="0.01"
                  value={stockForm.selling_price}
                  onChange={updateStockForm}
                  placeholder="0.00"
                  required
                />
              </Field>

              <Field label="Expiry date">
                <input
                  type="date"
                  name="expiry_date"
                  min={localDate()}
                  value={stockForm.expiry_date}
                  onChange={updateStockForm}
                />
              </Field>
            </div>

            <Field label="Stock receipt notes">
              <textarea
                name="notes"
                value={stockForm.notes}
                onChange={updateStockForm}
                rows={3}
                placeholder="Optional delivery or receipt notes"
              />
            </Field>

            <FormActions
              submitting={receivingStock}
              onCancel={() => {
                setStockFormOpen(false);
                setFormError("");
              }}
              label="Receive stock"
            />
          </form>
        </Panel>
      )}

      {/* -----------------------------------------------
          PHARMACY TABS
      ----------------------------------------------- */}

      <div className="module-tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={activeTab === key ? "module-tab active" : "module-tab"}
            onClick={() => {
              setActiveTab(key);
              setFormError("");
              setFormMessage("");
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* -----------------------------------------------
          INVENTORY TABLE
      ----------------------------------------------- */}

      <Panel
        title={tabs.find(([key]) => key === activeTab)?.[1]}
        action="Refresh"
        onAction={current.load}
      >
        <StateMessage
          loading={current.loading}
          error={current.error}
          onRetry={current.load}
        >
          <Table
            data={current.data}
            columns={columns}
            emptyMessage="No records found in this section."
          />
        </StateMessage>
      </Panel>
    </section>
  );
}

/* =========================================================
   LABORATORY MODULE
========================================================= */

n="Review laboratory requests and recorded test results."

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
    isDoctor;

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

  const [savingRequest, setSavingRequest] = useState(false);
  const [savingResult, setSavingResult] = useState(false);

  const [selectedRequest, setSelectedRequest] = useState(null);

  const [formError, setFormError] = useState("");
  const [formMessage, setFormMessage] = useState("");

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

  const current =
    activeTab === "requests"
      ? requestsResource
      : resultsResource;

  /* -------------------------------------------------------
     REFRESH
  ------------------------------------------------------- */

  const refreshLaboratory = async () => {
    await Promise.all([
      requestsResource.load(),
      resultsResource.load(),
      patientsResource.load()
    ]);
  };

  /* -------------------------------------------------------
     FORM HANDLERS
  ------------------------------------------------------- */

  const updateRequestForm = event => {
    const { name, value } = event.target;

    setRequestForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  const updateResultForm = event => {
    const { name, value } = event.target;

    setResultForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  const resetRequestForm = () => {
    setRequestForm({
      patient_id: "",
      appointment_id: "",
      test_name: "",
      priority: "normal",
      clinical_notes: ""
    });
  };

  const resetResultForm = () => {
    setResultForm({
      result_value: "",
      interpretation: "",
      notes: ""
    });
  };

  /* -------------------------------------------------------
     REQUEST A LABORATORY TEST

     POST /api/laboratory/requests

     Payload:
       patient_id
       appointment_id
       test_name
       priority
       clinical_notes

     Doctors and hospital administrators can request tests.
  ------------------------------------------------------- */

  const submitTestRequest = async event => {
    event.preventDefault();

    setFormError("");
    setFormMessage("");

    if (!canRequestTest) {
      setFormError(
        "Your account is not authorised to request laboratory tests."
      );
      return;
    }

    if (!requestForm.patient_id) {
      setFormError("Select a patient.");
      return;
    }

    if (!requestForm.test_name.trim()) {
      setFormError("Enter the laboratory test name.");
      return;
    }

    setSavingRequest(true);

    try {
      const payload = {
        patient_id: requestForm.patient_id,
        appointment_id: requestForm.appointment_id.trim() || null,
        test_name: requestForm.test_name.trim(),
        priority: requestForm.priority || "normal",
        clinical_notes: requestForm.clinical_notes.trim() || null
      };

      await apiRequest(
        ENDPOINTS.laboratoryRequests,
        {
          method: "POST",
          body: payload
        }
      );

      resetRequestForm();
      setRequestFormOpen(false);

      setFormMessage(
        "Laboratory test requested successfully."
      );

      await Promise.all([
        requestsResource.load(),
        resultsResource.load()
      ]);

      setActiveTab("requests");
    } catch (error) {
      setFormError(
        getError(
          error,
          "Unable to request the laboratory test."
        )
      );
    } finally {
      setSavingRequest(false);
    }
  };

  /* -------------------------------------------------------
     RECORD LABORATORY RESULTS

     POST /api/laboratory/requests/{request_id}/results

     Payload:
       result_value
       interpretation
       notes

     Laboratory technicians and authorised administrators
     can record results against an existing request.
  ------------------------------------------------------- */

  const openResultForm = request => {
    if (!canRecordResults || !request?.id) {
      setFormError(
        "You are not authorised to record laboratory results."
      );
      return;
    }

    setFormError("");
    setFormMessage("");

    setSelectedRequest(request);

    setResultForm({
      result_value: "",
      interpretation: "",
      notes: ""
    });

    setResultFormOpen(true);
    setRequestFormOpen(false);
  };

  const submitResult = async event => {
    event.preventDefault();

    setFormError("");
    setFormMessage("");

    if (!canRecordResults) {
      setFormError(
        "Your account is not authorised to record laboratory results."
      );
      return;
    }

    if (!selectedRequest?.id) {
      setFormError(
        "Select a valid laboratory request before recording its result."
      );
      return;
    }

    if (!resultForm.result_value.trim()) {
      setFormError("Enter the laboratory result.");
      return;
    }

    setSavingResult(true);

    try {
      const payload = {
        result_value: resultForm.result_value.trim(),
        interpretation: resultForm.interpretation.trim() || null,
        notes: resultForm.notes.trim() || null
      };

      const endpoint =
        `${ENDPOINTS.laboratoryRequests}/` +
        `${encodeURIComponent(selectedRequest.id)}/results`;

      await apiRequest(endpoint, {
        method: "POST",
        body: payload
      });

      const completedTest = selectedRequest.test_name || "Laboratory test";

      resetResultForm();
      setSelectedRequest(null);
      setResultFormOpen(false);

      setFormMessage(
        `Result recorded successfully for ${completedTest}.`
      );

      await Promise.all([
        requestsResource.load(),
        resultsResource.load()
      ]);

      setActiveTab("results");
    } catch (error) {
      setFormError(
        getError(
          error,
          "Unable to record the laboratory result."
        )
      );
    } finally {
      setSavingResult(false);
    }
  };

  /* -------------------------------------------------------
     REQUEST STATUS HELPERS
  ------------------------------------------------------- */

  const canRecordRequestResult = request => {
    const status = normalizedStatus(
      request?.status ||
      request?.request_status
    );

    return (
      Boolean(request?.id) &&
      ![
        "completed",
        "cancelled",
        "rejected",
        "finalized"
      ].includes(status)
    );
  };

  const requestColumns = [
    {
      key: "request_number",
      label: "Request",
      render: row =>
        row.request_number ||
        row.request_code ||
        row.id ||
        "—"
    },
    {
      key: "patient",
      label: "Patient",
      render: patientLabel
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
      key: "created_at",
      label: "Requested",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "status",
      label: "Status",
      render: row => (
        <StatusPill
          value={
            row.status ||
            row.request_status ||
            "pending"
          }
        />
      )
    },

    ...(canRecordResults
      ? [
          {
            key: "result_action",
            label: "Action",
            render: row => {
              if (!canRecordRequestResult(row)) {
                return (
                  <span className="module-help">
                    Already processed
                  </span>
                );
              }

              return (
                <button
                  type="button"
                  className="primary-button small-button"
                  onClick={() => openResultForm(row)}
                >
                  Record result
                </button>
              );
            }
          }
        ]
      : [])
  ];

  /* -------------------------------------------------------
     RESULTS TABLE
  ------------------------------------------------------- */

  const resultColumns = [
    {
      key: "result_number",
      label: "Result",
      render: row =>
        row.result_number ||
        row.result_code ||
        row.id ||
        "—"
    },
    {
      key: "patient",
      label: "Patient",
      render: patientLabel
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
      render: row =>
        row.result_value ??
        row.result ??
        "Not recorded"
    },
    {
      key: "interpretation",
      label: "Interpretation",
      render: row =>
        row.interpretation || "—"
    },
    {
      key: "result_status",
      label: "Result status",
      render: row => (
        <StatusPill
          value={
            row.result_status ||
            row.status ||
            "pending"
          }
        />
      )
    },
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(
        row.created_at ||
        row.recorded_at
      )
    }
  ];

  /* -------------------------------------------------------
     ROLE ACCESS
  ------------------------------------------------------- */

  if (!canViewLaboratory) {
    return (
      <section className="module-page">
        <Header
          title="Laboratory"
          description="Laboratory requests and results."
        />

        <div className="module-state">
          <p className="form-error">
            Your account does not have permission to access laboratory records.
            Contact your hospital administrator if you believe this is incorrect.
          </p>
        </div>
      </section>
    );
  }

  /* -------------------------------------------------------
     LABORATORY PAGE
  ------------------------------------------------------- */

  return (
    <section className="module-page">
      <Header
        title="Laboratory"
        description={
          isAdmin
            ? "Request laboratory tests for patients and review laboratory requests and results."
            : isDoctor
              ? "Review patient laboratory requests and results and request additional tests."
              : isLabTechnician
                ? "Process laboratory requests, record test results and review completed laboratory work."
                : "View your laboratory requests and results."
        }
        action="Refresh"
        onAction={refreshLaboratory}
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

      {/* -----------------------------------------------
          REQUEST TEST ACTION
      ----------------------------------------------- */}

      {canRequestTest && (
        <Panel
          title="Request laboratory test"
          action={
            requestFormOpen
              ? "Close"
              : "New test request"
          }
          onAction={() => {
            setRequestFormOpen(open => !open);
            setResultFormOpen(false);
            setSelectedRequest(null);
            setFormError("");
            setFormMessage("");
          }}
        >
          {requestFormOpen && (
            <form
              className="module-form"
              onSubmit={submitTestRequest}
            >
              <p className="module-help">
                Create a laboratory request for a registered patient.
                The request will appear in the laboratory technician's
                requests list.
              </p>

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
                        {patient.patient_number
                          ? `(${patient.patient_number})`
                          : ""}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Laboratory test">
                  <input
                    name="test_name"
                    value={requestForm.test_name}
                    onChange={updateRequestForm}
                    placeholder="e.g. Full Blood Count"
                    required
                  />
                </Field>

                <Field label="Priority">
                  <select
                    name="priority"
                    value={requestForm.priority}
                    onChange={updateRequestForm}
                  >
                    <option value="normal">
                      Normal
                    </option>
                    <option value="urgent">
                      Urgent
                    </option>
                    <option value="emergency">
                      Emergency
                    </option>
                  </select>
                </Field>

                <Field label="Appointment ID (optional)">
                  <input
                    name="appointment_id"
                    value={requestForm.appointment_id}
                    onChange={updateRequestForm}
                    placeholder="Linked appointment ID"
                  />
                </Field>
              </div>

              <Field label="Clinical notes">
                <textarea
                  name="clinical_notes"
                  value={requestForm.clinical_notes}
                  onChange={updateRequestForm}
                  rows={3}
                  placeholder="Clinical reason or additional instructions"
                />
              </Field>

              {patientsResource.loading && (
                <p className="module-help">
                  Loading patients...
                </p>
              )}

              {patientsResource.error && (
                <p className="form-error">
                  Unable to load patients: {patientsResource.error}
                </p>
              )}

              {!patientsResource.loading &&
                patientsResource.data.length === 0 && (
                  <p className="module-help">
                    No patients were returned by the patient endpoint.
                    Refresh the page or check the patient's hospital registration.
                  </p>
                )}

              <FormActions
                submitting={savingRequest}
                onCancel={() => {
                  setRequestFormOpen(false);
                  setFormError("");
                }}
                label="Submit test request"
              />
            </form>
          )}
        </Panel>
      )}

      {/* -----------------------------------------------
          RECORD RESULT FORM
      ----------------------------------------------- */}

      {canRecordResults && resultFormOpen && (
        <Panel
          title="Record laboratory result"
        >
          <form
            className="module-form"
            onSubmit={submitResult}
          >
            <div className="module-help">
              <strong>Selected request:</strong>{" "}
              {selectedRequest?.request_number ||
                selectedRequest?.id ||
                "—"}
              <br />

              <strong>Patient:</strong>{" "}
              {selectedRequest
                ? patientLabel(selectedRequest)
                : "—"}
              <br />

              <strong>Test:</strong>{" "}
              {selectedRequest?.test_name || "—"}
            </div>

            <Field label="Result value">
              <textarea
                name="result_value"
                value={resultForm.result_value}
                onChange={updateResultForm}
                rows={4}
                placeholder="Enter the laboratory findings or measured result"
                required
              />
            </Field>

            <Field label="Interpretation">
              <textarea
                name="interpretation"
                value={resultForm.interpretation}
                onChange={updateResultForm}
                rows={3}
                placeholder="Clinical interpretation, if applicable"
              />
            </Field>

            <Field label="Additional notes">
              <textarea
                name="notes"
                value={resultForm.notes}
                onChange={updateResultForm}
                rows={3}
                placeholder="Additional laboratory notes"
              />
            </Field>

            <p className="module-help">
              The result will be linked to the selected laboratory
              request. The backend remains responsible for validating
              permissions and saving the result.
            </p>

            <FormActions
              submitting={savingResult}
              onCancel={() => {
                setResultFormOpen(false);
                setSelectedRequest(null);
                setFormError("");
              }}
              label="Save laboratory result"
            />
          </form>
        </Panel>
      )}

      {/* -----------------------------------------------
          LABORATORY TABS
      ----------------------------------------------- */}

      <div className="module-tabs">
        <button
          type="button"
          className={
            activeTab === "requests"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() => {
            setActiveTab("requests");
            setFormError("");
            setFormMessage("");
          }}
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
          onClick={() => {
            setActiveTab("results");
            setFormError("");
            setFormMessage("");
          }}
        >
          Results
        </button>
      </div>

      {/* -----------------------------------------------
          REQUESTS / RESULTS TABLE
      ----------------------------------------------- */}

      <Panel
        title={
          activeTab === "requests"
            ? "Laboratory requests"
            : "Laboratory results"
        }
        action="Refresh"
        onAction={current.load}
      >
        <StateMessage
          loading={current.loading}
          error={current.error}
          onRetry={current.load}
        >
          <Table
            data={current.data}
            emptyMessage={
              activeTab === "requests"
                ? "No laboratory requests found."
                : "No laboratory results found."
            }
            columns={
              activeTab === "requests"
                ? requestColumns
                : resultColumns
            }
          />
        </StateMessage>
      </Panel>
    </section>
  );
}


/* =========================================================
   BILLING MODULE
========================================================= */

export function BillingModule() {
  const { role } = useAuth();

  const normalizedRole = normalizedStatus(role);

  const isPatient = normalizedRole === "patient";

  const isAdmin = [
    "hospital_admin",
    "hospital_administrator",
    "admin",
    "administrator"
  ].includes(normalizedRole);

  /*
   * Patients must only load their own invoices.
   * Admins continue using the full invoice endpoint.
   */
  const invoiceEndpoint = isPatient
    ? ENDPOINTS.myInvoices
    : ENDPOINTS.invoices;

  const invoicesResource = useRemoteList(
    invoiceEndpoint,
    ["invoices"]
  );

  /*
   * The outstanding endpoint is intended for admin-wide
   * outstanding balances. Patients use their own invoices.
   */
  const outstandingResource = useRemoteList(
    isPatient ? ENDPOINTS.myInvoices : ENDPOINTS.outstanding,
    ["outstanding", "balances", "invoices"]
  );

  /*
   * Patients use their own payment endpoint.
   * Staff retain the hospital payment history endpoint.
   */
  const paymentsResource = useRemoteList(
    isPatient ? ENDPOINTS.myPayments : ENDPOINTS.payments,
    ["payments"]
  );

  const patientsResource = useRemoteList(
    isPatient ? "/api/patients/mine" : ENDPOINTS.patients,
    ["patients", "registrations"]
  );

  const [activeTab, setActiveTab] = useState("invoices");

  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionLoading, setActionLoading] = useState("");

  const [invoiceFormOpen, setInvoiceFormOpen] = useState(false);
  const [invoiceSaving, setInvoiceSaving] = useState(false);

  const [invoiceForm, setInvoiceForm] = useState({
    patient_id: "",
    description: "",
    due_at: "",
    tax_amount: "0",
    item_description: "",
    service_type: "other",
    quantity: "1",
    unit_price: ""
  });

  const [paymentPrompt, setPaymentPrompt] = useState(null);
  const [phoneNumber, setPhoneNumber] = useState("");

  const current =
    activeTab === "invoices"
      ? invoicesResource
      : activeTab === "outstanding"
        ? outstandingResource
        : paymentsResource;

  const refreshBilling = async () => {
    await Promise.all([
      invoicesResource.load(),
      outstandingResource.load(),
      paymentsResource.load()
    ]);
  };

  const updateInvoiceForm = event => {
    const { name, value } = event.target;

    setInvoiceForm(currentForm => ({
      ...currentForm,
      [name]: value
    }));
  };

  /* -------------------------------------------------------
     CREATE INVOICE: ADMIN ONLY
  ------------------------------------------------------- */

  const createInvoice = async event => {
    event.preventDefault();

    setActionError("");
    setActionMessage("");

    if (!isAdmin) {
      setActionError("You are not authorised to create invoices.");
      return;
    }

    if (!invoiceForm.patient_id) {
      setActionError("Select a patient before creating the invoice.");
      return;
    }

    if (!invoiceForm.item_description.trim()) {
      setActionError("Enter a description for the invoice item.");
      return;
    }

    const quantity = Number(invoiceForm.quantity);
    const unitPrice = Number(invoiceForm.unit_price);
    const taxAmount = Number(invoiceForm.tax_amount || 0);

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||
      !Number.isFinite(taxAmount) ||
      taxAmount < 0
    ) {
      setActionError("Enter valid quantity, unit price and tax amounts.");
      return;
    }

    setInvoiceSaving(true);

    try {
      const payload = {
        patient_id: invoiceForm.patient_id,
        description: invoiceForm.description.trim() || null,
        due_at: invoiceForm.due_at
          ? new Date(
              `${invoiceForm.due_at}T23:59:00+03:00`
            ).toISOString()
          : null,
        tax_amount: taxAmount,
        items: [
          {
            service_type: invoiceForm.service_type,
            description: invoiceForm.item_description.trim(),
            quantity,
            unit_price: unitPrice
          }
        ]
      };

      await apiRequest(ENDPOINTS.invoices, {
        method: "POST",
        body: payload
      });

      setInvoiceForm({
        patient_id: "",
        description: "",
        due_at: "",
        tax_amount: "0",
        item_description: "",
        service_type: "other",
        quantity: "1",
        unit_price: ""
      });

      setInvoiceFormOpen(false);

      setActionMessage("Invoice created and issued successfully.");

      await refreshBilling();
      setActiveTab("invoices");
    } catch (err) {
      setActionError(getError(err, "Unable to create invoice."));
    } finally {
      setInvoiceSaving(false);
    }
  };

  /* -------------------------------------------------------
     CANCEL INVOICE: ADMIN ONLY
  ------------------------------------------------------- */

  const cancelInvoice = async invoice => {
    if (!isAdmin || !invoice?.id) return;

    const status = normalizedStatus(
      invoice.invoice_status || invoice.status
    );

    if (["paid", "cancelled", "fully_paid"].includes(status)) {
      return;
    }

    const confirmed = window.confirm(
      `Cancel invoice ${invoice.invoice_number || invoice.id}?`
    );

    if (!confirmed) return;

    setActionError("");
    setActionMessage("");
    setActionLoading(`invoice:${invoice.id}`);

    try {
      await apiRequest(
        `${ENDPOINTS.invoices}/${encodeURIComponent(invoice.id)}/cancel`,
        { method: "PATCH" }
      );

      setActionMessage("Invoice cancelled.");

      await refreshBilling();
    } catch (err) {
      setActionError(getError(err, "Unable to cancel invoice."));
    } finally {
      setActionLoading("");
    }
  };

  /* -------------------------------------------------------
     CREATE OR REUSE PAYMENT RECORD
  ------------------------------------------------------- */

  const createPaymentForInvoice = async (invoice, method) => {
    if (!invoice?.id) {
      setActionError("Invoice ID is missing.");
      return null;
    }

    const balance = invoiceBalance(invoice);

    if (!Number.isFinite(balance) || balance <= 0) {
      setActionError("This invoice has no outstanding balance.");
      return null;
    }

    const existing = paymentsResource.data.find(payment =>
      String(payment.invoice_id) === String(invoice.id) &&
      normalizedStatus(payment.payment_method) === method &&
      normalizedStatus(
        payment.payment_status || payment.status
      ) === "pending"
    );

    if (existing) {
      return existing;
    }

    const response = await apiRequest(
      isPatient ? ENDPOINTS.myPayments : ENDPOINTS.paymentCreate,
      {
        method: "POST",
        body: {
          invoice_id: invoice.id,
          payment_method: method,
          amount: balance,
          description:
            invoice.description ||
            invoice.invoice_number ||
            "Invoice payment"
        }
      }
    );

    const created =
      response?.data?.payment ||
      response?.payment ||
      response?.data ||
      response;

    if (!created?.id) {
      await paymentsResource.load();

      throw new Error(
        "Payment was created but its ID was not returned. Refresh payment records before prompting."
      );
    }

    return created;
  };

  /* -------------------------------------------------------
     OPEN M-PESA PROMPT
  ------------------------------------------------------- */

  const openMpesaPrompt = payment => {
    setActionError("");
    setActionMessage("");

    setPaymentPrompt(payment);

    setPhoneNumber(
      payment?.phone_number ||
      payment?.metadata?.phone_number ||
      payment?.patient?.phone_number ||
      ""
    );
  };

  /* -------------------------------------------------------
     SEND M-PESA STK PUSH
  ------------------------------------------------------- */

  const promptMpesa = async event => {
    event.preventDefault();

    if (!paymentPrompt?.id) {
      setActionError("Payment record is missing.");
      return;
    }

    if (!isPatient && !isAdmin) {
      setActionError("You are not authorised to initiate this payment.");
      return;
    }

    const phone = phoneNumber.replace(/\s+/g, "");

    if (!/^(?:254[17]\d{8}|0[17]\d{8}|[17]\d{8})$/.test(phone)) {
      setActionError("Enter a valid Kenyan M-Pesa phone number.");
      return;
    }

    setActionError("");
    setActionMessage("");

    setActionLoading(`mpesa:${paymentPrompt.id}`);

    try {
      const stkEndpoint = isPatient
        ? `${ENDPOINTS.myPayments}/${encodeURIComponent(paymentPrompt.id)}/mpesa/stk-push`
        : `/api/payments/${encodeURIComponent(paymentPrompt.id)}/mpesa/stk-push`;

      await apiRequest(
        stkEndpoint,
        {
          method: "POST",
          body: {
            phone_number: phone
          }
        }
      );

      setPaymentPrompt(null);
      setPhoneNumber("");

      setActionMessage(
        "M-Pesa payment prompt sent. Check your phone and enter your M-Pesa PIN. The invoice will remain outstanding until the payment is verified successfully."
      );

      await refreshBilling();
    } catch (err) {
      setActionError(
        getError(
          err,
          "Unable to send the M-Pesa payment prompt. Your invoice balance has not been cleared."
        )
      );
    } finally {
      setActionLoading("");
    }
  };

  /* -------------------------------------------------------
     START M-PESA PAYMENT FROM INVOICE
  ------------------------------------------------------- */

  const startMpesaForInvoice = async invoice => {
    setActionError("");
    setActionMessage("");

    if (!isPatient && !isAdmin) {
      setActionError("You are not authorised to initiate payments.");
      return;
    }

    setActionLoading(`create-mpesa:${invoice.id}`);

    try {
      const payment = await createPaymentForInvoice(
        invoice,
        "mpesa"
      );

      if (payment) {
        openMpesaPrompt(payment);
      }
    } catch (err) {
      setActionError(
        getError(err, "Unable to prepare the M-Pesa payment.")
      );
    } finally {
      setActionLoading("");
    }
  };

  /* -------------------------------------------------------
     CONFIRM CASH PAYMENT: ADMIN ONLY
  ------------------------------------------------------- */

  const confirmCashPayment = async payment => {
    if (!isAdmin) {
      setActionError("Only an administrator can confirm cash payments.");
      return;
    }

    if (!payment?.id) {
      setActionError("Payment ID is missing. Refresh payment records.");
      return;
    }

    if (normalizedStatus(payment.payment_method) !== "cash") {
      setActionError("Only cash payments can be confirmed here.");
      return;
    }

    if (normalizedStatus(payment.payment_status) === "paid") {
      setActionError("This payment has already been settled.");
      return;
    }

    if (normalizedStatus(payment.payment_status) !== "pending") {
      setActionError("Only pending cash payments can be confirmed.");
      return;
    }

    const confirmed = window.confirm(
      `Confirm that ${currencyLabel(payment.amount)} was physically received? This will settle the linked invoice.`
    );

    if (!confirmed) return;

    setActionError("");
    setActionMessage("");
    setActionLoading(`cash:${payment.id}`);

    try {
      await apiRequest(
        `/api/payments/${encodeURIComponent(payment.id)}/cash/confirm`,
        {
          method: "POST",
          body: {}
        }
      );

      setActionMessage(
        "Cash payment confirmed and invoice settlement updated."
      );

      await refreshBilling();
    } catch (err) {
      setActionError(
        getError(
          err,
          "Unable to confirm cash payment. The payment has not been marked as paid."
        )
      );
    } finally {
      setActionLoading("");
    }
  };

  /* -------------------------------------------------------
     RECORD CASH PAYMENT DIRECTLY FROM AN INVOICE
  ------------------------------------------------------- */

  const recordCashForInvoice = async invoice => {
    if (!isAdmin) return;

    setActionError("");
    setActionMessage("");
    setActionLoading(`create-cash:${invoice.id}`);

    try {
      const payment = await createPaymentForInvoice(
        invoice,
        "cash"
      );

      if (!payment?.id) {
        throw new Error("Unable to create a cash payment record.");
      }

      await apiRequest(
        `/api/payments/${encodeURIComponent(payment.id)}/cash/confirm`,
        {
          method: "POST",
          body: {}
        }
      );

      setActionMessage(
        "Cash receipt recorded and invoice balance settled."
      );

      await refreshBilling();
    } catch (err) {
      setActionError(
        getError(err, "Unable to record and confirm the cash payment.")
      );
    } finally {
      setActionLoading("");
    }
  };

  /* -------------------------------------------------------
     INVOICE TABLE
  ------------------------------------------------------- */

  const invoiceColumns = [
    {
      key: "invoice_number",
      label: "Invoice"
    },
    {
      key: "patient",
      label: "Patient",
      render: row =>
        patientLabel(row) ||
        row.patient_number ||
        "Patient"
    },
    {
      key: "total_amount",
      label: "Total",
      render: row => currencyLabel(invoiceTotal(row))
    },
    {
      key: "amount_paid",
      label: "Paid",
      render: row => currencyLabel(invoicePaid(row))
    },
    {
      key: "balance_due",
      label: "Outstanding",
      render: row => currencyLabel(invoiceBalance(row))
    },
    {
      key: "invoice_status",
      label: "Status",
      render: row => (
        <StatusPill
          value={
            row.invoice_status ||
            row.payment_status ||
            row.status
          }
        />
      )
    },
    {
      key: "due_at",
      label: "Due date",
      render: row => dateLabel(row.due_at || row.due_date)
    },

    ...(isPatient
      ? [
          {
            key: "patient_payment_action",
            label: "Payment",
            render: row => {
              const balance = invoiceBalance(row);

              const status = normalizedStatus(
                row.invoice_status || row.status
              );

              if (
                balance <= 0 ||
                ["paid", "cancelled", "fully_paid"].includes(status)
              ) {
                return (
                  <span className="module-help">
                    No payment due
                  </span>
                );
              }

              return (
                <button
                  type="button"
                  className="primary-button small-button"
                  disabled={Boolean(actionLoading)}
                  onClick={() => startMpesaForInvoice(row)}
                >
                  {actionLoading === `create-mpesa:${row.id}`
                    ? "Preparing..."
                    : "Pay with M-Pesa"}
                </button>
              );
            }
          }
        ]
      : []),

    ...(isAdmin
      ? [
          {
            key: "actions",
            label: "Actions",
            render: row => {
              const status = normalizedStatus(
                row.invoice_status || row.status
              );

              const balance = invoiceBalance(row);

              if (
                ["paid", "cancelled", "fully_paid"].includes(status)
              ) {
                return "—";
              }

              return (
                <div className="module-actions">
                  {balance > 0 && (
                    <>
                      <button
                        type="button"
                        className="primary-button small-button"
                        disabled={Boolean(actionLoading)}
                        onClick={() => startMpesaForInvoice(row)}
                      >
                        {actionLoading === `create-mpesa:${row.id}`
                          ? "Preparing..."
                          : "Prompt M-Pesa"}
                      </button>

                      <button
                        type="button"
                        className="secondary-button small-button"
                        disabled={Boolean(actionLoading)}
                        onClick={() => recordCashForInvoice(row)}
                      >
                        {actionLoading === `create-cash:${row.id}`
                          ? "Recording..."
                          : "Record cash received"}
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    className="secondary-button small-button"
                    disabled={Boolean(actionLoading)}
                    onClick={() => cancelInvoice(row)}
                  >
                    Cancel invoice
                  </button>
                </div>
              );
            }
          }
        ]
      : [])
  ];

  /* -------------------------------------------------------
     PAYMENT RECORDS TABLE
  ------------------------------------------------------- */

  const paymentColumns = [
    {
      key: "created_at",
      label: "Date",
      render: row => dateLabel(row.created_at)
    },
    {
      key: "patient",
      label: "Patient",
      render: row => {
        const linkedPatient = patientsResource.data.find(
          patient =>
            String(patient.profile_id) ===
            String(row.patient_profile_id)
        );

        return (
          row.patient_name ||
          row.patient?.full_name ||
          row.patient?.profile?.full_name ||
          linkedPatient?.profile?.full_name ||
          linkedPatient?.full_name ||
          linkedPatient?.patient_number ||
          row.patient_profile_id ||
          "Patient"
        );
      }
    },
    {
      key: "invoice_id",
      label: "Invoice",
      render: row => {
        const linkedInvoice = invoicesResource.data.find(
          invoice =>
            String(invoice.id) === String(row.invoice_id)
        );

        return (
          row.invoice_number ||
          row.invoice?.invoice_number ||
          linkedInvoice?.invoice_number ||
          row.invoice_id ||
          "—"
        );
      }
    },
    {
      key: "amount",
      label: "Amount",
      render: row => currencyLabel(row.amount)
    },
    {
      key: "payment_method",
      label: "Method",
      render: row => statusLabel(row.payment_method)
    },
    {
      key: "payment_status",
      label: "Payment status",
      render: row => (
        <StatusPill value={row.payment_status || "pending"} />
      )
    },
    {
      key: "provider_reference",
      label: "Reference",
      render: row =>
        row.provider_reference ||
        row.mpesa_receipt_number ||
        row.transaction_reference ||
        "—"
    },

    ...(isAdmin
      ? [
          {
            key: "actions",
            label: "Actions",
            render: row => {
              const status = normalizedStatus(
                row.payment_status
              );

              const method = normalizedStatus(
                row.payment_method
              );

              if (method === "cash" && status === "pending") {
                return (
                  <button
                    type="button"
                    className="primary-button small-button"
                    disabled={Boolean(actionLoading)}
                    onClick={() => confirmCashPayment(row)}
                  >
                    {actionLoading === `cash:${row.id}`
                      ? "Confirming..."
                      : "Confirm cash"}
                  </button>
                );
              }

              if (
                method === "mpesa" &&
                ["pending", "failed"].includes(status)
              ) {
                return (
                  <button
                    type="button"
                    className="primary-button small-button"
                    disabled={Boolean(actionLoading)}
                    onClick={() => openMpesaPrompt(row)}
                  >
                    Send M-Pesa prompt
                  </button>
                );
              }

              return "—";
            }
          }
        ]
      : [])
  ];

  /* -------------------------------------------------------
     BILLING PAGE
  ------------------------------------------------------- */

  return (
    <section className="module-page">
      <Header
        title="Billing"
        description={
          isPatient
            ? "View your invoices, make payments and track outstanding balances."
            : "Create invoices, follow up outstanding balances, prompt M-Pesa payments and confirm cash received."
        }
        action="Refresh"
        onAction={refreshBilling}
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

      {/* ADMIN ONLY: CREATE INVOICE */}

      {isAdmin && (
        <Panel
          title="Create invoice"
          action={invoiceFormOpen ? "Close" : "New invoice"}
          onAction={() => {
            setInvoiceFormOpen(open => !open);
            setActionError("");
            setActionMessage("");
          }}
        >
          {invoiceFormOpen && (
            <form
              className="module-form"
              onSubmit={createInvoice}
            >
              <Field label="Patient">
                <select
                  name="patient_id"
                  value={invoiceForm.patient_id}
                  onChange={updateInvoiceForm}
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

              <Field label="Invoice description">
                <input
                  name="description"
                  value={invoiceForm.description}
                  onChange={updateInvoiceForm}
                  placeholder="e.g. Consultation and laboratory services"
                />
              </Field>

              <div className="module-form-grid">
                <Field label="Invoice item">
                  <input
                    name="item_description"
                    value={invoiceForm.item_description}
                    onChange={updateInvoiceForm}
                    placeholder="e.g. General consultation"
                    required
                  />
                </Field>

                <Field label="Service type">
                  <select
                    name="service_type"
                    value={invoiceForm.service_type}
                    onChange={updateInvoiceForm}
                  >
                    <option value="appointment">Appointment</option>
                    <option value="consultation">Consultation</option>
                    <option value="laboratory">Laboratory</option>
                    <option value="prescription">Prescription</option>
                    <option value="pharmacy">Pharmacy</option>
                    <option value="other">Other</option>
                  </select>
                </Field>

                <Field label="Quantity">
                  <input
                    type="number"
                    name="quantity"
                    min="0.01"
                    step="0.01"
                    value={invoiceForm.quantity}
                    onChange={updateInvoiceForm}
                    required
                  />
                </Field>

                <Field label="Unit price (KES)">
                  <input
                    type="number"
                    name="unit_price"
                    min="0.01"
                    step="0.01"
                    value={invoiceForm.unit_price}
                    onChange={updateInvoiceForm}
                    required
                  />
                </Field>

                <Field label="Tax amount (KES)">
                  <input
                    type="number"
                    name="tax_amount"
                    min="0"
                    step="0.01"
                    value={invoiceForm.tax_amount}
                    onChange={updateInvoiceForm}
                  />
                </Field>

                <Field label="Due date">
                  <input
                    type="date"
                    name="due_at"
                    min={localDate()}
                    value={invoiceForm.due_at}
                    onChange={updateInvoiceForm}
                  />
                </Field>
              </div>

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
                submitting={invoiceSaving}
                onCancel={() => setInvoiceFormOpen(false)}
                label="Create and issue invoice"
              />
            </form>
          )}
        </Panel>
      )}

      {/* BILLING TABS */}

      <div className="module-tabs">
        <button
          type="button"
          className={activeTab === "invoices" ? "module-tab active" : "module-tab"}
          onClick={() => setActiveTab("invoices")}
        >
          Invoices
        </button>

        <button
          type="button"
          className={activeTab === "outstanding" ? "module-tab active" : "module-tab"}
          onClick={() => setActiveTab("outstanding")}
        >
          Outstanding balances
        </button>

        {isAdmin && (
          <button
            type="button"
            className={activeTab === "payments" ? "module-tab active" : "module-tab"}
            onClick={() => setActiveTab("payments")}
          >
            Payment records
          </button>
        )}
      </div>

      {/* M-PESA PROMPT FORM */}

      {paymentPrompt && (isAdmin || isPatient) && (
        <Panel title="Pay invoice with M-Pesa">
          <form
            className="module-form"
            onSubmit={promptMpesa}
          >
            <p>
              Payment amount:{" "}
              <strong>
                {currencyLabel(paymentPrompt.amount)}
              </strong>
            </p>

            <Field label="M-Pesa phone number">
              <input
                type="tel"
                value={phoneNumber}
                onChange={event =>
                  setPhoneNumber(event.target.value)
                }
                placeholder="07XXXXXXXX or 2547XXXXXXXX"
                required
              />
            </Field>

            <p className="module-help">
              An M-Pesa STK prompt will be sent to this number.
              Check your phone and enter your M-Pesa PIN.
              Your invoice will remain outstanding until the
              payment is verified successfully.
            </p>

            <FormActions
              submitting={
                actionLoading === `mpesa:${paymentPrompt.id}`
              }
              onCancel={() => {
                setPaymentPrompt(null);
                setPhoneNumber("");
                setActionError("");
              }}
              label="Send STK prompt"
            />
          </form>
        </Panel>
      )}

      {/* ACTIVE BILLING RECORDS */}

      <Panel
        title={
          activeTab === "invoices"
            ? "Invoice records"
            : activeTab === "outstanding"
              ? "Outstanding balances"
              : "All payment records"
        }
        action="Refresh"
        onAction={current.load}
      >
        <StateMessage
          loading={current.loading}
          error={current.error}
          onRetry={current.load}
        >
          {activeTab === "invoices" ? (
            <Table
              data={invoicesResource.data}
              emptyMessage="No invoices found."
              columns={invoiceColumns}
            />
          ) : activeTab === "outstanding" ? (
            <Table
              data={
                isPatient
                  ? outstandingResource.data.filter(
                      invoice => invoiceBalance(invoice) > 0
                    )
                  : outstandingResource.data
              }
              emptyMessage="No outstanding balances found."
              columns={invoiceColumns}
            />
          ) : (
            <Table
              data={paymentsResource.data}
              emptyMessage="No payment records found."
              columns={paymentColumns}
            />
          )}
        </StateMessage>
      </Panel>
    </section>
  );
}
