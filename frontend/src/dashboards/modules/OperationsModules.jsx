
import { useCallback, useEffect, useState } from "react";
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
  mpesa: "/api/payments/mpesa/stk-push",
  patientPayments: "/api/payments/mine",
  patientMpesa: "/api/payments/mine",
  cashConfirmation: "/api/payments/cash/confirm"
};

/*
 * Handles both direct arrays and the nested response format:
 *
 * {
 *   success: true,
 *   data: {
 *     invoices: [],
 *     count: 0
 *   }
 * }
 */
function rowsOf(response) {
  if (Array.isArray(response)) return response;

  const payload = response?.data ?? response;

  if (Array.isArray(payload)) return payload;

  const possibleArrays = [
    payload?.invoices,
    payload?.payments,
    payload?.items,
    payload?.results,
    payload?.records,
    payload?.prescriptions,
    payload?.medicines,
    payload?.stock,
    payload?.patients,
    payload?.medical_records,
    payload?.requests,

    response?.invoices,
    response?.payments,
    response?.items,
    response?.results,
    response?.records
  ];

  for (const value of possibleArrays) {
    if (Array.isArray(value)) return value;
  }

  return [];
}

function dateLabel(value) {
  if (!value) return "—";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString();
}

function money(value, currency = "KES") {
  const amount = Number(value || 0);

  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format(amount);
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

function Panel({ title, action, onAction, children }) {
  return (
    <div className="module-panel">
      <div className="module-panel-heading">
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

      {children}
    </div>
  );
}

function StateMessage({ loading, error, onRetry, children }) {
  if (loading) {
    return <div className="module-state">Loading data...</div>;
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

  return children;
}

function Table({ columns, data, emptyMessage }) {
  if (!data.length) {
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
          {data.map((item, index) => (
            <tr key={item.id || item.uuid || index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render
                    ? column.render(item)
                    : item[column.key] ?? "—"}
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

function useRemoteList(endpoint) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(endpoint);
      setData(rowsOf(response));
    } catch (err) {
      setError(err.message || "Unable to load records.");
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, setData, loading, error, load };
}

function usePatients() {
  const [patients, setPatients] = useState([]);

  const loadPatients = useCallback(async () => {
    try {
      const response = await apiRequest(ENDPOINTS.patients);
      setPatients(rowsOf(response));
    } catch {
      setPatients([]);
    }
  }, []);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  return { patients, loadPatients };
}

function patientLabel(item) {
  return (
    item.patient?.full_name ||
    item.patient_name ||
    item.patient?.name ||
    item.full_name ||
    item.name ||
    item.patient_id ||
    "—"
  );
}

function statusLabel(value) {
  return String(value || "pending").replaceAll("_", " ");
}

function medicineName(medicine) {
  return (
    medicine.medicine_name ||
    medicine.generic_name ||
    medicine.brand_name ||
    medicine.name ||
    "Unnamed medicine"
  );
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

export function PrescriptionsModule() {
  const { role, membership } = useAuth();

  const {
    data: prescriptions,
    loading,
    error,
    load
  } = useRemoteList(ENDPOINTS.prescriptions);

  const {
    data: medicalRecords,
    loading: recordsLoading,
    error: recordsError,
    load: loadMedicalRecords
  } = useRemoteList(ENDPOINTS.medicalRecords);

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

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

  const canCreate = role === "doctor";

  const finalizedRecords = medicalRecords.filter(
    (record) =>
      String(record.record_status || "").toLowerCase() === "finalized"
  );

  const selectedRecord = finalizedRecords.find(
    (record) => record.id === form.medical_record_id
  );

  const updateForm = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const updateItem = (index, event) => {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [event.target.name]: event.target.value
            }
          : item
      )
    );
  };

  const addItem = () => {
    setItems((current) => [...current, emptyMedicine()]);
  };

  const removeItem = (index) => {
    setItems((current) =>
      current.length > 1
        ? current.filter((_, itemIndex) => itemIndex !== index)
        : current
    );
  };

  const submitPrescription = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!doctorMembershipId) {
      setFormError(
        "Your active hospital membership could not be identified. Refresh your account session before creating a prescription."
      );
      return;
    }

    if (!form.medical_record_id || !selectedRecord) {
      setFormError(
        "Select a finalized medical record before creating the prescription."
      );
      return;
    }

    if (!selectedRecord.patient_id) {
      setFormError(
        "The selected medical record does not contain a patient reference."
      );
      return;
    }

    if (
      items.some(
        (item) =>
          !item.medicine_name.trim() ||
          !item.dosage.trim() ||
          !item.frequency.trim() ||
          !item.duration_days ||
          Number(item.duration_days) <= 0 ||
          !item.quantity ||
          Number(item.quantity) <= 0
      )
    ) {
      setFormError(
        "Complete the medicine name, dosage, frequency, duration and quantity for every medicine."
      );
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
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
      };

      await apiRequest(ENDPOINTS.prescriptions, {
        method: "POST",
        body: JSON.stringify(payload)
      });

      setForm({
        medical_record_id: "",
        clinical_instructions: "",
        valid_until: ""
      });

      setItems([emptyMedicine()]);
      setFormOpen(false);

      await load();
    } catch (err) {
      setFormError(
        err.message || "Unable to create prescription."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const issuePrescription = async (prescription) => {
    if (!prescription.id) return;

    const confirmed = window.confirm(
      `Issue prescription ${prescription.prescription_number || prescription.id}? It will then become available to the pharmacy.`
    );

    if (!confirmed) return;

    try {
      await apiRequest(
        `${ENDPOINTS.prescriptions}/${prescription.id}/issue`,
        { method: "POST" }
      );

      await load();
    } catch (err) {
      window.alert(err.message || "Unable to issue prescription.");
    }
  };

  const cancelPrescription = async (prescription) => {
    if (!prescription.id) return;

    const reason = window.prompt(
      "Enter the reason for cancelling this prescription:"
    );

    if (!reason || !reason.trim()) return;

    try {
      await apiRequest(
        `${ENDPOINTS.prescriptions}/${prescription.id}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({ reason: reason.trim() })
        }
      );

      await load();
    } catch (err) {
      window.alert(err.message || "Unable to cancel prescription.");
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

      {formOpen && (
        <form className="module-form" onSubmit={submitPrescription}>
          <h2>Create prescription</h2>

          <Field label="Finalized medical record">
            <select
              name="medical_record_id"
              value={form.medical_record_id}
              onChange={updateForm}
              required
              disabled={recordsLoading}
            >
              <option value="">
                {recordsLoading
                  ? "Loading medical records..."
                  : "Select finalized medical record"}
              </option>

              {finalizedRecords.map((record) => (
                <option key={record.id} value={record.id}>
                  {record.record_number || record.id}
                  {" | "}
                  {patientLabel(record)}
                  {" | "}
                  {record.created_at
                    ? dateLabel(record.created_at)
                    : "No date"}
                </option>
              ))}
            </select>
          </Field>

          {recordsError && (
            <p className="form-error">{recordsError}</p>
          )}

          {!recordsLoading && !finalizedRecords.length && (
            <p className="module-state">
              No finalized medical records are available. A medical record must be finalized before a prescription can be created.
            </p>
          )}

          {selectedRecord && (
            <div className="module-nested-form">
              <p>
                <strong>Patient:</strong> {patientLabel(selectedRecord)}
              </p>

              <p>
                <strong>Medical record:</strong>{" "}
                {selectedRecord.record_number || selectedRecord.id}
              </p>
            </div>
          )}

          <Field label="Clinical instructions">
            <textarea
              name="clinical_instructions"
              value={form.clinical_instructions}
              onChange={updateForm}
              rows="3"
              placeholder="Additional clinical instructions for the pharmacy or patient"
            />
          </Field>

          <Field label="Prescription valid until">
            <input
              type="date"
              name="valid_until"
              value={form.valid_until}
              onChange={updateForm}
              min={new Date().toISOString().slice(0, 10)}
            />
          </Field>

          <div className="module-panel-heading">
            <h2>Prescribed medicines</h2>

            <button
              type="button"
              className="secondary-button"
              onClick={addItem}
            >
              Add medicine
            </button>
          </div>

          {items.map((item, index) => (
            <div className="module-nested-form" key={index}>
              <div className="module-panel-heading">
                <h3>Medicine {index + 1}</h3>

                {items.length > 1 && (
                  <button
                    type="button"
                    className="text-button danger-text"
                    onClick={() => removeItem(index)}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="module-form-grid">
                <Field label="Medicine name">
                  <input
                    name="medicine_name"
                    value={item.medicine_name}
                    onChange={(event) => updateItem(index, event)}
                    required
                  />
                </Field>

                <Field label="Strength">
                  <input
                    name="strength"
                    value={item.strength}
                    onChange={(event) => updateItem(index, event)}
                    placeholder="e.g. 500 mg"
                  />
                </Field>

                <Field label="Dosage">
                  <input
                    name="dosage"
                    value={item.dosage}
                    onChange={(event) => updateItem(index, event)}
                    placeholder="e.g. 1 tablet"
                    required
                  />
                </Field>

                <Field label="Route">
                  <select
                    name="route"
                    value={item.route}
                    onChange={(event) => updateItem(index, event)}
                  >
                    <option value="oral">Oral</option>
                    <option value="topical">Topical</option>
                    <option value="intravenous">Intravenous</option>
                    <option value="intramuscular">Intramuscular</option>
                    <option value="subcutaneous">Subcutaneous</option>
                    <option value="inhalation">Inhalation</option>
                    <option value="ophthalmic">Ophthalmic</option>
                    <option value="otic">Otic</option>
                    <option value="rectal">Rectal</option>
                    <option value="other">Other</option>
                  </select>
                </Field>

                <Field label="Frequency">
                  <input
                    name="frequency"
                    value={item.frequency}
                    onChange={(event) => updateItem(index, event)}
                    placeholder="e.g. Twice daily"
                    required
                  />
                </Field>

                <Field label="Duration in days">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    name="duration_days"
                    value={item.duration_days}
                    onChange={(event) => updateItem(index, event)}
                    required
                  />
                </Field>

                <Field label="Quantity">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    name="quantity"
                    value={item.quantity}
                    onChange={(event) => updateItem(index, event)}
                    required
                  />
                </Field>

                <Field label="Patient instructions">
                  <input
                    name="instructions"
                    value={item.instructions}
                    onChange={(event) => updateItem(index, event)}
                    placeholder="e.g. Take after meals"
                  />
                </Field>
              </div>
            </div>
          ))}

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            label="Create prescription"
          />
        </form>
      )}

      <Panel title="Prescription records" action="Refresh" onAction={load}>
        <StateMessage loading={loading} error={error} onRetry={load}>
          <Table
            data={prescriptions}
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
                render: (row) => dateLabel(row.created_at)
              },
              {
                key: "prescription_status",
                label: "Status",
                render: (row) => (
                  <span className="status-pill">
                    {statusLabel(row.prescription_status)}
                  </span>
                )
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  const status = String(
                    row.prescription_status || ""
                  ).toLowerCase();

                  if (role !== "doctor") return "—";

                  return (
                    <div className="table-actions">
                      {status === "draft" && (
                        <button
                          type="button"
                          className="primary-button small-button"
                          onClick={() => issuePrescription(row)}
                        >
                          Issue
                        </button>
                      )}

                      {["draft", "issued"].includes(status) && (
                        <button
                          type="button"
                          className="secondary-button small-button"
                          onClick={() => cancelPrescription(row)}
                        >
                          Cancel
                        </button>
                      )}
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

export function PharmacyModule() {
  const { role } = useAuth();

  const {
    data: medicines,
    loading,
    error,
    load
  } = useRemoteList(ENDPOINTS.medicines);

  const [stock, setStock] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);

  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    medicine_id: "",
    supplier_id: "",
    batch_number: "",
    quantity_received: "",
    unit_cost: "",
    selling_price: "",
    expiry_date: ""
  });

  const canManage = ["pharmacist", "hospital_admin"].includes(role);

  const loadPharmacyData = useCallback(async () => {
    setStockLoading(true);
    setStockError("");

    try {
      const [
        stockResponse,
        lowStockResponse,
        prescriptionResponse
      ] = await Promise.all([
        apiRequest(ENDPOINTS.stock),
        apiRequest(ENDPOINTS.lowStock),
        apiRequest(ENDPOINTS.prescriptions)
      ]);

      setStock(rowsOf(stockResponse));
      setLowStock(rowsOf(lowStockResponse));
      setPrescriptions(rowsOf(prescriptionResponse));
    } catch (err) {
      setStockError(
        err.message || "Unable to load pharmacy information."
      );
    } finally {
      setStockLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPharmacyData();
  }, [loadPharmacyData]);

  const updateForm = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const receiveStock = async (event) => {
    event.preventDefault();
    setFormError("");

    if (
      !form.medicine_id ||
      !form.batch_number.trim() ||
      !form.quantity_received ||
      Number(form.quantity_received) <= 0 ||
      !form.expiry_date
    ) {
      setFormError(
        "Complete the medicine, batch, quantity and expiry date."
      );
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest(ENDPOINTS.receiveStock, {
        method: "POST",
        body: JSON.stringify({
          medicine_id: form.medicine_id,
          supplier_id: form.supplier_id || null,
          batch_number: form.batch_number.trim(),
          quantity_received: Number(form.quantity_received),
          unit_cost: Number(form.unit_cost || 0),
          selling_price: Number(form.selling_price || 0),
          expiry_date: form.expiry_date
        })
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

      await Promise.all([
        load(),
        loadPharmacyData()
      ]);
    } catch (err) {
      setFormError(err.message || "Unable to receive stock.");
    } finally {
      setSubmitting(false);
    }
  };

  const dispensePrescription = async (prescription) => {
    const prescriptionId = prescription.id;

    if (!prescriptionId) return;

    const confirmed = window.confirm(
      `Confirm dispensing prescription ${prescription.prescription_number || prescriptionId}? The server will validate stock batches and deduct stock only if the complete dispensing operation succeeds.`
    );

    if (!confirmed) return;

    try {
      await apiRequest(ENDPOINTS.dispense, {
        method: "POST",
        body: JSON.stringify({
          prescription_id: prescriptionId
        })
      });

      await loadPharmacyData();

      window.alert("Prescription dispensing request completed.");
    } catch (err) {
      window.alert(
        err.message || "Unable to dispense prescription."
      );
    }
  };

  const pendingPrescriptions = prescriptions.filter(
    (item) =>
      String(item.prescription_status || "").toLowerCase() === "issued"
  );

  return (
    <section className="module-page">
      <Header
        title="Pharmacy management"
        description="Manage medicine inventory, stock batches and prescription dispensing."
        action={canManage ? "Receive stock" : null}
        onAction={() => setFormOpen((value) => !value)}
      />

      {formOpen && (
        <form className="module-form" onSubmit={receiveStock}>
          <h2>Receive medicine stock</h2>

          <div className="module-form-grid">
            <Field label="Medicine">
              <select
                name="medicine_id"
                value={form.medicine_id}
                onChange={updateForm}
                required
              >
                <option value="">Select medicine</option>

                {medicines.map((medicine) => (
                  <option key={medicine.id} value={medicine.id}>
                    {medicineName(medicine)}
                    {medicine.strength
                      ? ` ${medicine.strength}`
                      : ""}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Supplier ID">
              <input
                name="supplier_id"
                value={form.supplier_id}
                onChange={updateForm}
                placeholder="Optional supplier reference"
              />
            </Field>

            <Field label="Batch number">
              <input
                name="batch_number"
                value={form.batch_number}
                onChange={updateForm}
                required
              />
            </Field>

            <Field label="Quantity received">
              <input
                type="number"
                min="0.01"
                step="0.01"
                name="quantity_received"
                value={form.quantity_received}
                onChange={updateForm}
                required
              />
            </Field>

            <Field label="Unit cost">
              <input
                type="number"
                min="0"
                step="0.01"
                name="unit_cost"
                value={form.unit_cost}
                onChange={updateForm}
              />
            </Field>

            <Field label="Selling price">
              <input
                type="number"
                min="0"
                step="0.01"
                name="selling_price"
                value={form.selling_price}
                onChange={updateForm}
              />
            </Field>

            <Field label="Expiry date">
              <input
                type="date"
                name="expiry_date"
                value={form.expiry_date}
                onChange={updateForm}
                required
              />
            </Field>
          </div>

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            label="Record received stock"
          />
        </form>
      )}

      <div className="module-stats-grid">
        <div className="module-stat-card">
          <span>Medicine catalogue</span>
          <strong>{medicines.length}</strong>
        </div>

        <div className="module-stat-card">
          <span>Low stock alerts</span>
          <strong>{lowStock.length}</strong>
        </div>

        <div className="module-stat-card">
          <span>Prescriptions awaiting dispensing</span>
          <strong>{pendingPrescriptions.length}</strong>
        </div>
      </div>

      <Panel
        title="Medicine stock"
        action="Refresh"
        onAction={() => {
          load();
          loadPharmacyData();
        }}
      >
        <StateMessage
          loading={loading || stockLoading}
          error={error || stockError}
          onRetry={() => {
            load();
            loadPharmacyData();
          }}
        >
          <Table
            data={stock}
            emptyMessage="No stock records found."
            columns={[
              {
                key: "medicine",
                label: "Medicine",
                render: (row) =>
                  row.medicine_name ||
                  row.generic_name ||
                  row.medicine?.medicine_name ||
                  row.medicine?.generic_name ||
                  "—"
              },
              {
                key: "available_stock",
                label: "Available",
                render: (row) =>
                  row.available_stock ??
                  row.quantity_available ??
                  0
              },
              {
                key: "reorder_level",
                label: "Reorder level",
                render: (row) =>
                  row.reorder_level ?? row.medicine?.reorder_level ?? "—"
              },
              {
                key: "expiry_date",
                label: "Expiry",
                render: (row) => row.expiry_date || "Batch-based"
              }
            ]}
          />
        </StateMessage>
      </Panel>

      <Panel title="Low stock alerts">
        <Table
          data={lowStock}
          emptyMessage="No low-stock alerts."
          columns={[
            {
              key: "medicine_name",
              label: "Medicine",
              render: (row) =>
                row.medicine_name ||
                row.generic_name ||
                row.medicine?.generic_name ||
                "—"
            },
            {
              key: "available_stock",
              label: "Available",
              render: (row) => row.available_stock ?? 0
            },
            {
              key: "reorder_level",
              label: "Reorder level"
            }
          ]}
        />
      </Panel>

      <Panel
        title="Prescriptions awaiting dispensing"
        action="Refresh"
        onAction={loadPharmacyData}
      >
        <Table
          data={pendingPrescriptions}
          emptyMessage="No issued prescriptions are waiting for dispensing."
          columns={[
            {
              key: "patient",
              label: "Patient",
              render: patientLabel
            },
            {
              key: "prescription_number",
              label: "Prescription"
            },
            {
              key: "created_at",
              label: "Date",
              render: (row) => dateLabel(row.created_at)
            },
            {
              key: "prescription_status",
              label: "Status",
              render: (row) =>
                statusLabel(row.prescription_status)
            },
            {
              key: "action",
              label: "Action",
              render: (row) =>
                canManage ? (
                  <button
                    type="button"
                    className="primary-button small-button"
                    onClick={() => dispensePrescription(row)}
                  >
                    Dispense
                  </button>
                ) : "—"
            }
          ]}
        />
      </Panel>
    </section>
  );
}

export function LaboratoryModule() {
  const { role } = useAuth();

  const {
    data: requests,
    loading,
    error,
    load
  } = useRemoteList(ENDPOINTS.labRequests);

  const { patients } = usePatients();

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

  const canRequest = [
    "doctor",
    "nurse",
    "hospital_admin"
  ].includes(role);

  const canProcess = [
    "lab_technician",
    "hospital_admin"
  ].includes(role);

  const updateRequestForm = (event) => {
    setRequestForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const submitRequest = async (event) => {
    event.preventDefault();
    setFormError("");

    if (
      !requestForm.patient_id ||
      !requestForm.test_name.trim()
    ) {
      setFormError(
        "Select a patient and enter the requested test."
      );
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest(ENDPOINTS.labRequests, {
        method: "POST",
        body: JSON.stringify({
          ...requestForm,
          appointment_id: requestForm.appointment_id || null,
          test_name: requestForm.test_name.trim(),
          clinical_notes: requestForm.clinical_notes.trim()
        })
      });

      setRequestForm({
        patient_id: "",
        appointment_id: "",
        test_name: "",
        priority: "normal",
        clinical_notes: ""
      });

      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(
        err.message || "Unable to create laboratory request."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openResultForm = (request) => {
    setSelectedRequest(request);

    setResultForm({
      result: "",
      interpretation: "",
      notes: ""
    });

    setFormError("");
    setResultOpen(true);
  };

  const submitResult = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!selectedRequest?.id || !resultForm.result.trim()) {
      setFormError("Enter the laboratory result.");
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest(ENDPOINTS.labResults, {
        method: "POST",
        body: JSON.stringify({
          laboratory_request_id: selectedRequest.id,
          result: resultForm.result.trim(),
          interpretation: resultForm.interpretation.trim(),
          notes: resultForm.notes.trim()
        })
      });

      setResultOpen(false);
      setSelectedRequest(null);
      await load();
    } catch (err) {
      setFormError(
        err.message || "Unable to save laboratory result."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="module-page">
      <Header
        title="Laboratory"
        description="Track test requests, process samples and record laboratory results."
        action={canRequest ? "New test request" : null}
        onAction={() => setFormOpen((value) => !value)}
      />

      {formOpen && (
        <form className="module-form" onSubmit={submitRequest}>
          <h2>Request laboratory test</h2>

          <Field label="Patient">
            <select
              name="patient_id"
              value={requestForm.patient_id}
              onChange={updateRequestForm}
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

          <Field label="Appointment ID">
            <input
              name="appointment_id"
              value={requestForm.appointment_id}
              onChange={updateRequestForm}
            />
          </Field>

          <Field label="Test requested">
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
              <option value="stat">STAT</option>
            </select>
          </Field>

          <Field label="Clinical notes">
            <textarea
              name="clinical_notes"
              value={requestForm.clinical_notes}
              onChange={updateRequestForm}
              rows="3"
            />
          </Field>

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            label="Submit test request"
          />
        </form>
      )}

      {resultOpen && (
        <form className="module-form" onSubmit={submitResult}>
          <h2>Record laboratory result</h2>

          <p>
            Patient:{" "}
            {selectedRequest
              ? patientLabel(selectedRequest)
              : "—"}
          </p>

          <p>
            Test:{" "}
            {selectedRequest?.test_name ||
              selectedRequest?.test_type ||
              "—"}
          </p>

          <Field label="Result">
            <textarea
              value={resultForm.result}
              onChange={(event) =>
                setResultForm((current) => ({
                  ...current,
                  result: event.target.value
                }))
              }
              rows="4"
              required
            />
          </Field>

          <Field label="Interpretation">
            <textarea
              value={resultForm.interpretation}
              onChange={(event) =>
                setResultForm((current) => ({
                  ...current,
                  interpretation: event.target.value
                }))
              }
              rows="3"
            />
          </Field>

          <Field label="Additional notes">
            <textarea
              value={resultForm.notes}
              onChange={(event) =>
                setResultForm((current) => ({
                  ...current,
                  notes: event.target.value
                }))
              }
              rows="2"
            />
          </Field>

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => setResultOpen(false)}
            submitting={submitting}
            label="Save result"
          />
        </form>
      )}

      <Panel title="Laboratory requests" action="Refresh" onAction={load}>
        <StateMessage loading={loading} error={error} onRetry={load}>
          <Table
            data={requests}
            emptyMessage="No laboratory requests found."
            columns={[
              {
                key: "patient",
                label: "Patient",
                render: patientLabel
              },
              {
                key: "test_name",
                label: "Test",
                render: (row) =>
                  row.test_name || row.test_type || "—"
              },
              {
                key: "priority",
                label: "Priority"
              },
              {
                key: "created_at",
                label: "Requested",
                render: (row) => dateLabel(row.created_at)
              },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <span className="status-pill">
                    {statusLabel(row.status)}
                  </span>
                )
              },
              {
                key: "action",
                label: "Action",
                render: (row) => {
                  const status = String(
                    row.status || ""
                  ).toLowerCase();

                  const completed = [
                    "completed",
                    "resulted",
                    "cancelled"
                  ].includes(status);

                  return canProcess && !completed ? (
                    <button
                      type="button"
                      className="primary-button small-button"
                      onClick={() => openResultForm(row)}
                    >
                      Record result
                    </button>
                  ) : "—";
                }
              }
            ]}
          />
        </StateMessage>
      </Panel>
    </section>
  );
}

export function BillingModule() {
  const { role } = useAuth();

  const {
    data: invoices,
    loading,
    error,
    load
  } = useRemoteList(ENDPOINTS.invoices);

  const [outstanding, setOutstanding] = useState([]);
  const [outstandingLoading, setOutstandingLoading] = useState(true);
  const [outstandingError, setOutstandingError] = useState("");
  const [outstandingTotal, setOutstandingTotal] = useState(null);

  const { patients } = usePatients();

  const [formOpen, setFormOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    patient_id: "",
    description: "",
    due_date: "",
    items: [
      {
        description: "",
        quantity: "1",
        unit_price: ""
      }
    ]
  });

  const canManage = [
    "receptionist",
    "hospital_admin"
  ].includes(role);

  const canPay = role === "patient";

  const loadOutstanding = useCallback(async () => {
    setOutstandingLoading(true);
    setOutstandingError("");

    try {
      const response = await apiRequest(ENDPOINTS.outstanding);

      const rows = rowsOf(response);
      setOutstanding(rows);

      const payload = response?.data ?? response;

      if (
        payload &&
        payload.total_outstanding !== undefined
      ) {
        setOutstandingTotal(
          Number(payload.total_outstanding || 0)
        );
      } else {
        setOutstandingTotal(null);
      }
    } catch (err) {
      setOutstandingError(
        err.message || "Unable to load outstanding balances."
      );
    } finally {
      setOutstandingLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOutstanding();
  }, [loadOutstanding]);

  const updateForm = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const updateInvoiceItem = (index, event) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [event.target.name]: event.target.value
            }
          : item
      )
    }));
  };

  const addInvoiceItem = () => {
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        {
          description: "",
          quantity: "1",
          unit_price: ""
        }
      ]
    }));
  };

  const removeInvoiceItem = (index) => {
    setForm((current) => ({
      ...current,
      items: current.items.length > 1
        ? current.items.filter(
            (_, itemIndex) => itemIndex !== index
          )
        : current.items
    }));
  };

  const invoiceTotal = form.items.reduce(
    (total, item) =>
      total +
      Number(item.quantity || 0) *
      Number(item.unit_price || 0),
    0
  );

  const createInvoice = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!form.patient_id || !form.items.length) {
      setFormError(
        "Select a patient and add at least one invoice item."
      );
      return;
    }

    if (
      form.items.some(
        (item) =>
          !item.description.trim() ||
          Number(item.quantity) <= 0 ||
          item.unit_price === "" ||
          Number(item.unit_price) < 0
      )
    ) {
      setFormError(
        "Complete every invoice item with a valid quantity and price."
      );
      return;
    }

    setSubmitting(true);

    try {
      await apiRequest(ENDPOINTS.invoices, {
        method: "POST",
        body: JSON.stringify({
          patient_id: form.patient_id,
          due_date: form.due_date || null,
          items: form.items.map((item) => ({
            description: item.description.trim(),
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price)
          }))
        })
      });

      setForm({
        patient_id: "",
        description: "",
        due_date: "",
        items: [
          {
            description: "",
            quantity: "1",
            unit_price: ""
          }
        ]
      });

      setFormOpen(false);

      await Promise.all([
        load(),
        loadOutstanding()
      ]);
    } catch (err) {
      setFormError(err.message || "Unable to create invoice.");
    } finally {
      setSubmitting(false);
    }
  };

  /*
   * Patient payment flow:
   * 1. Create a payment against the invoice.
   * 2. Ask the backend to initiate the STK Push.
   * 3. Do not alter the invoice balance in the browser.
   * 4. Refresh invoice and outstanding lists regardless
   *    of whether initiation succeeds or fails.
   *
   * The verified M-Pesa callback is responsible for settlement.
   */
  const initiateMpesa = async (invoice) => {
    const phone = window.prompt(
      "Enter the M-Pesa phone number to receive the payment request:"
    );

    if (!phone || !phone.trim()) return;

    try {
      if (canPay) {
        const paymentResponse = await apiRequest(
          ENDPOINTS.patientPayments,
          {
            method: "POST",
            body: JSON.stringify({
              invoice_id: invoice.id,
              method: "mpesa"
            })
          }
        );

        const payment =
          paymentResponse?.data?.payment ||
          paymentResponse?.data ||
          paymentResponse?.payment ||
          paymentResponse;

        const paymentId =
          payment?.id ||
          payment?.payment_id;

        if (!paymentId) {
          throw new Error(
            "Payment was created, but the payment reference was not returned. Refresh your billing page before trying again."
          );
        }

        await apiRequest(
          `${ENDPOINTS.patientMpesa}/${paymentId}/mpesa/stk-push`,
          {
            method: "POST",
            body: JSON.stringify({
              phone_number: phone.trim()
            })
          }
        );
      } else {
        await apiRequest(ENDPOINTS.mpesa, {
          method: "POST",
          body: JSON.stringify({
            invoice_id: invoice.id,
            phone_number: phone.trim()
          })
        });
      }

      window.alert(
        "M-Pesa payment request submitted. Your invoice will remain outstanding until the payment is successfully verified."
      );
    } catch (err) {
      window.alert(
        err.message ||
        "Unable to initiate M-Pesa payment. Any unpaid invoice balance remains outstanding."
      );
    } finally {
      await Promise.all([
        load(),
        loadOutstanding()
      ]);
    }
  };

  const confirmCash = async (invoice) => {
    const confirmed = window.confirm(
      "Confirm that cash has physically been received by the authorized staff member?"
    );

    if (!confirmed) return;

    try {
      await apiRequest(ENDPOINTS.cashConfirmation, {
        method: "POST",
        body: JSON.stringify({
          invoice_id: invoice.id,
          amount: invoice.balance_due ?? invoice.total_amount
        })
      });

      await Promise.all([
        load(),
        loadOutstanding()
      ]);
    } catch (err) {
      window.alert(
        err.message || "Unable to confirm cash payment."
      );
    }
  };

  const calculatedOutstanding = outstanding.reduce(
    (sum, item) =>
      sum +
      Number(
        item.balance_due ??
        item.outstanding_balance ??
        item.balance ??
        0
      ),
    0
  );

  const displayedOutstanding =
    outstandingTotal !== null
      ? outstandingTotal
      : calculatedOutstanding;

  return (
    <section className="module-page">
      <Header
        title="Billing and payments"
        description={
          canPay
            ? "View your invoices, track outstanding balances and make secure payments."
            : "Create invoices, monitor balances and record payment activity."
        }
        action={canManage ? "Create invoice" : null}
        onAction={() => setFormOpen((value) => !value)}
      />

      {formOpen && canManage && (
        <form className="module-form" onSubmit={createInvoice}>
          <h2>Create patient invoice</h2>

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

          <Field label="Due date">
            <input
              type="date"
              name="due_date"
              value={form.due_date}
              onChange={updateForm}
            />
          </Field>

          <div className="module-panel-heading">
            <h2>Invoice items</h2>

            <button
              type="button"
              className="secondary-button"
              onClick={addInvoiceItem}
            >
              Add item
            </button>
          </div>

          {form.items.map((item, index) => (
            <div className="module-nested-form" key={index}>
              <div className="module-panel-heading">
                <h3>Item {index + 1}</h3>

                {form.items.length > 1 && (
                  <button
                    type="button"
                    className="text-button danger-text"
                    onClick={() => removeInvoiceItem(index)}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="module-form-grid">
                <Field label="Description">
                  <input
                    name="description"
                    value={item.description}
                    onChange={(event) =>
                      updateInvoiceItem(index, event)
                    }
                    required
                  />
                </Field>

                <Field label="Quantity">
                  <input
                    type="number"
                    min="1"
                    name="quantity"
                    value={item.quantity}
                    onChange={(event) =>
                      updateInvoiceItem(index, event)
                    }
                    required
                  />
                </Field>

                <Field label="Unit price (KES)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    name="unit_price"
                    value={item.unit_price}
                    onChange={(event) =>
                      updateInvoiceItem(index, event)
                    }
                    required
                  />
                </Field>
              </div>
            </div>
          ))}

          <div className="invoice-total">
            <span>Estimated invoice total</span>
            <strong>{money(invoiceTotal)}</strong>
          </div>

          {formError && <p className="form-error">{formError}</p>}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            label="Create invoice"
          />
        </form>
      )}

      <div className="module-stats-grid">
        <div className="module-stat-card">
          <span>Invoices loaded</span>
          <strong>{invoices.length}</strong>
        </div>

        <div className="module-stat-card">
          <span>Outstanding accounts</span>
          <strong>{outstanding.length}</strong>
        </div>

        <div className="module-stat-card">
          <span>Outstanding balance</span>
          <strong>{money(displayedOutstanding)}</strong>
        </div>
      </div>

      <Panel
        title="Invoices"
        action="Refresh"
        onAction={() => {
          load();
          loadOutstanding();
        }}
      >
        <StateMessage loading={loading} error={error} onRetry={load}>
          <Table
            data={invoices}
            emptyMessage="No invoices found."
            columns={[
              {
                key: "invoice_number",
                label: "Invoice"
              },
              {
                key: "patient",
                label: "Patient",
                render: patientLabel
              },
              {
                key: "total_amount",
                label: "Total",
                render: (row) =>
                  money(
                    row.total_amount,
                    row.currency || "KES"
                  )
              },
              {
                key: "balance_due",
                label: "Balance",
                render: (row) =>
                  money(
                    row.balance_due ??
                    row.outstanding_balance ??
                    row.balance ??
                    0,
                    row.currency || "KES"
                  )
              },
              {
                key: "invoice_status",
                label: "Status",
                render: (row) => (
                  <span className="status-pill">
                    {statusLabel(
                      row.invoice_status || row.status
                    )}
                  </span>
                )
              },
              {
                key: "payment_actions",
                label: "Payment actions",
                render: (row) => {
                  const status = String(
                    row.invoice_status || row.status || ""
                  ).toLowerCase();

                  const balance = Number(
                    row.balance_due ??
                    row.outstanding_balance ??
                    row.balance ??
                    0
                  );

                  const unpaid = (
                    balance > 0 &&
                    !["paid", "cancelled", "void"].includes(status)
                  );

                  if (!unpaid || (!canManage && !canPay)) {
                    return "—";
                  }

                  return (
                    <div className="table-actions">
                      <button
                        type="button"
                        className="primary-button small-button"
                        onClick={() => initiateMpesa(row)}
                      >
                        {canPay ? "Pay with M-Pesa" : "M-Pesa"}
                      </button>

                      {canManage && (
                        <button
                          type="button"
                          className="secondary-button small-button"
                          onClick={() => confirmCash(row)}
                        >
                          Cash
                        </button>
                      )}
                    </div>
                  );
                }
              }
            ]}
          />
        </StateMessage>
      </Panel>

      <Panel
        title="Outstanding balances"
        action="Refresh"
        onAction={loadOutstanding}
      >
        <StateMessage
          loading={outstandingLoading}
          error={outstandingError}
          onRetry={loadOutstanding}
        >
          <Table
            data={outstanding}
            emptyMessage="No outstanding balances found."
            columns={[
              {
                key: "patient",
                label: "Patient",
                render: patientLabel
              },
              {
                key: "invoice_number",
                label: "Invoice"
              },
              {
                key: "balance_due",
                label: "Outstanding",
                render: (row) =>
                  money(
                    row.balance_due ??
                    row.outstanding_balance ??
                    row.balance ??
                    0
                  )
              },
              {
                key: "due_date",
                label: "Due date"
              }
            ]}
          />
        </StateMessage>
      </Panel>
    </section>
  );
}
