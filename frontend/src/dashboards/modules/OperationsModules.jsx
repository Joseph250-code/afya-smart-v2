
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
  pharmacySuppliers: "/api/pharmacy/suppliers",
  pharmacyStock: "/api/pharmacy/stock",
  pharmacyBatches: "/api/pharmacy/stock/batches",
  pharmacyMovements: "/api/pharmacy/stock/movements",
  pharmacyLowStock: "/api/pharmacy/alerts/low-stock",
  pharmacyExpiring: "/api/pharmacy/alerts/expiring",
  pharmacyExpired: "/api/pharmacy/alerts/expired",

  laboratoryRequests: "/api/laboratory/requests",
  laboratoryResults: "/api/laboratory/results",

  invoices: "/api/billing/invoices",
  myInvoices: "/api/billing/invoices/mine",
  outstanding: "/api/billing/outstanding"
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
    .replace(/\b\w/g, (character) =>
      character.toUpperCase()
    );
}

function getError(error, fallback) {
  return (
    error?.message ||
    error?.response?.data?.message ||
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
    "medicines",
    "stock",
    "batches",
    "movements"
  ];

  for (const key of keys) {
    if (Array.isArray(response?.[key])) {
      return response[key];
    }
  }

  if (Array.isArray(response?.data?.items)) {
    return response.data.items;
  }

  if (Array.isArray(response?.data?.results)) {
    return response.data.results;
  }

  if (Array.isArray(response?.data?.records)) {
    return response.data.records;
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

function extractInvoiceRows(response) {
  return getRows(response, [
    "invoices",
    "outstanding",
    "balances"
  ]);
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

function Panel({
  title,
  action,
  onAction,
  children
}) {
  return (
    <section className="module-panel">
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
    </section>
  );
}

function Table({
  data,
  columns,
  emptyMessage = "No records found."
}) {
  if (!data.length) {
    return (
      <div className="module-state">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="module-table-wrapper">
      <table className="module-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {data.map((row, index) => (
            <tr key={row.id || index}>
              {columns.map((column) => (
                <td key={column.key}>
                  {column.render
                    ? column.render(row)
                    : row?.[column.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   PRESCRIPTIONS MODULE
========================================================= */

export function PrescriptionsModule() {
  const { role, membership } = useAuth();

  const normalizedRole = normalizedStatus(role);

  const prescriptionsResource = useRemoteList(
    ENDPOINTS.prescriptions,
    ["prescriptions"]
  );

  const recordsResource = useRemoteList(
    ENDPOINTS.medicalRecords,
    ["medical_records"]
  );

  const {
    data: prescriptions,
    loading,
    error,
    load
  } = prescriptionsResource;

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

  const [items, setItems] = useState([
    emptyMedicine()
  ]);

  const doctorMembershipId =
    membership?.id ||
    membership?.membership_id ||
    membership?.hospital_membership_id ||
    "";

  const canCreate = normalizedRole === "doctor";
  const canManage = canCreate;

  const finalizedRecords = useMemo(
    () =>
      medicalRecords.filter((record) =>
        normalizedStatus(
          record.record_status || record.status
        ) === "finalized"
      ),
    [medicalRecords]
  );

  const prescribableRecords = useMemo(
    () =>
      finalizedRecords.filter((record) =>
        Boolean(record.appointment_id)
      ),
    [finalizedRecords]
  );

  const selectedRecord = prescribableRecords.find(
    (record) =>
      String(record.id) ===
      String(form.medical_record_id)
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

  const submitPrescription = async (event) => {
    event.preventDefault();
    setFormError("");

    if (!doctorMembershipId) {
      setFormError(
        "Your active hospital membership could not be identified. Refresh your session or contact the hospital administrator."
      );
      return;
    }

    if (!selectedRecord) {
      setFormError(
        "Select a finalized medical record linked to an appointment before creating a prescription."
      );
      return;
    }

    if (!selectedRecord.patient_id) {
      setFormError(
        "The selected medical record does not contain a patient reference."
      );
      return;
    }

    if (!selectedRecord.appointment_id) {
      setFormError(
        "The selected medical record must be linked to an appointment."
      );
      return;
    }

    if (
      items.some((item) =>
        !item.medicine_name.trim() ||
        !item.dosage.trim() ||
        !item.frequency.trim() ||
        !Number.isInteger(Number(item.duration_days)) ||
        Number(item.duration_days) <= 0 ||
        !Number.isFinite(Number(item.quantity)) ||
        Number(item.quantity) <= 0
      )
    ) {
      setFormError(
        "Complete the medicine name, dosage, frequency, valid duration and quantity for every medicine."
      );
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
          clinical_instructions:
            form.clinical_instructions.trim() || null,
          valid_until: form.valid_until || null,
          items: items.map((item) => ({
            medicine_name: item.medicine_name.trim(),
            strength: item.strength.trim() || null,
            dosage: item.dosage.trim(),
            route: item.route,
            frequency: item.frequency.trim(),
            duration_days: Number(item.duration_days),
            quantity: Number(item.quantity),
            instructions:
              item.instructions.trim() || null
          }))
        }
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
        getError(err, "Unable to create prescription.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  const changePrescriptionStatus = async (
    prescription,
    action
  ) => {
    if (!prescription?.id) return;

    setActionError("");

    if (action === "issue") {
      const confirmed = window.confirm(
        `Issue prescription ${
          prescription.prescription_number ||
          prescription.id
        }? It will become available to the pharmacy.`
      );

      if (!confirmed) return;
    }

    let reason;

    if (action === "cancel") {
      reason = window.prompt(
        "Enter the reason for cancelling this prescription:"
      );

      if (!reason?.trim()) return;
    }

    try {
      await apiRequest(
        `${ENDPOINTS.prescriptions}${encodeURIComponent(
          prescription.id
        )}/${action}`,
        {
          method: "POST",
          ...(reason
            ? {
                body: {
                  reason: reason.trim()
                }
              }
            : {})
        }
      );

      await load();
    } catch (err) {
      setActionError(
        getError(
          err,
          `Unable to ${action} prescription.`
        )
      );
    }
  };

  return (
    <section className="module-page">
      <Header
        title="Prescriptions"
        description="Create prescriptions from finalized medical records linked to appointments, issue them and track their pharmacy status."
        action={canCreate ? "New prescription" : null}
        onAction={() => {
          setFormError("");
          setFormOpen((value) => !value);
          loadMedicalRecords();
        }}
      />

      {formOpen && canCreate && (
        <form
          className="module-form"
          onSubmit={submitPrescription}
        >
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

              {prescribableRecords.map((record) => (
                <option
                  key={record.id}
                  value={record.id}
                >
                  {record.record_number || record.id}
                  {" | "}
                  {patientLabel(record)}
                  {" | "}
                  {dateLabel(record.created_at)}
                </option>
              ))}
            </select>
          </Field>

          {recordsError && (
            <p className="form-error">
              {recordsError}
            </p>
          )}

          {!recordsLoading &&
            finalizedRecords.length === 0 && (
              <p className="module-state">
                No finalized medical records are available.
                Complete and finalize a medical record before
                prescribing.
              </p>
            )}

          {!recordsLoading &&
            finalizedRecords.length > 0 &&
            prescribableRecords.length === 0 && (
              <p className="module-state">
                Finalized medical records exist, but none is
                linked to an appointment. Prescriptions require
                a finalized record linked to the patient's
                appointment.
              </p>
            )}

          {selectedRecord && (
            <div className="module-nested-form">
              <p>
                <strong>Patient:</strong>{" "}
                {patientLabel(selectedRecord)}
              </p>

              <p>
                <strong>Medical record:</strong>{" "}
                {selectedRecord.record_number ||
                  selectedRecord.id}
              </p>

              <p>
                <strong>Appointment:</strong>{" "}
                {selectedRecord.appointment_id}
              </p>
            </div>
          )}

          <Field label="Clinical instructions">
            <textarea
              name="clinical_instructions"
              value={form.clinical_instructions}
              onChange={updateForm}
              rows="3"
              placeholder="Additional instructions for the pharmacy or patient"
            />
          </Field>

          <Field label="Prescription valid until">
            <input
              type="date"
              name="valid_until"
              value={form.valid_until}
              min={localDate()}
              onChange={updateForm}
            />
          </Field>

          <div className="module-panel-heading">
            <h2>Prescribed medicines</h2>

            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setItems((current) => [
                  ...current,
                  emptyMedicine()
                ])
              }
            >
              Add medicine
            </button>
          </div>

          {items.map((item, index) => (
            <div
              className="module-nested-form"
              key={index}
            >
              <div className="module-panel-heading">
                <h3>Medicine {index + 1}</h3>

                {items.length > 1 && (
                  <button
                    type="button"
                    className="text-button danger-text"
                    onClick={() =>
                      setItems((current) =>
                        current.filter(
                          (_, itemIndex) =>
                            itemIndex !== index
                        )
                      )
                    }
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
                    onChange={(event) =>
                      updateItem(index, event)
                    }
                    required
                  />
                </Field>

                <Field label="Strength">
                  <input
                    name="strength"
                    value={item.strength}
                    onChange={(event) =>
                      updateItem(index, event)
                    }
                    placeholder="e.g. 500 mg"
                  />
                </Field>

                <Field label="Dosage">
                  <input
                    name="dosage"
                    value={item.dosage}
                    onChange={(event) =>
                      updateItem(index, event)
                    }
                    placeholder="e.g. 1 tablet"
                    required
                  />
                </Field>

                <Field label="Route">
                  <select
                    name="route"
                    value={item.route}
                    onChange={(event) =>
                      updateItem(index, event)
                    }
                  >
                    {[
                      "oral",
                      "topical",
                      "intravenous",
                      "intramuscular",
                      "subcutaneous",
                      "inhalation",
                      "ophthalmic",
                      "otic",
                      "rectal",
                      "other"
                    ].map((route) => (
                      <option
                        key={route}
                        value={route}
                      >
                        {statusLabel(route)}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Frequency">
                  <input
                    name="frequency"
                    value={item.frequency}
                    onChange={(event) =>
                      updateItem(index, event)
                    }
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
                    onChange={(event) =>
                      updateItem(index, event)
                    }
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
                    onChange={(event) =>
                      updateItem(index, event)
                    }
                    required
                  />
                </Field>

                <Field label="Patient instructions">
                  <input
                    name="instructions"
                    value={item.instructions}
                    onChange={(event) =>
                      updateItem(index, event)
                    }
                    placeholder="e.g. Take after meals"
                  />
                </Field>
              </div>
            </div>
          ))}

          {formError && (
            <p className="form-error">
              {formError}
            </p>
          )}

          <FormActions
            onCancel={() => setFormOpen(false)}
            submitting={submitting}
            label="Create prescription"
          />
        </form>
      )}

      {actionError && (
        <p className="form-error">
          {actionError}
        </p>
      )}

      <Panel
        title="Prescription records"
        action="Refresh"
        onAction={load}
      >
        <StateMessage
          loading={loading}
          error={error}
          onRetry={load}
        >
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
                render: (row) =>
                  dateLabel(row.created_at)
              },
              {
                key: "prescription_status",
                label: "Status",
                render: (row) => (
                  <StatusPill
                    value={
                      row.prescription_status ||
                      row.status
                    }
                  />
                )
              },
              {
                key: "dispensing_status",
                label: "Pharmacy status",
                render: (row) => (
                  <StatusPill
                    value={
                      row.dispensing_status ||
                      "pending"
                    }
                  />
                )
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  const status = normalizedStatus(
                    row.prescription_status ||
                    row.status
                  );

                  if (!canManage) return "—";

                  return (
                    <div className="table-actions">
                      {status === "draft" && (
                        <button
                          type="button"
                          className="primary-button small-button"
                          onClick={() =>
                            changePrescriptionStatus(
                              row,
                              "issue"
                            )
                          }
                        >
                          Issue
                        </button>
                      )}

                      {["draft", "issued"].includes(
                        status
                      ) && (
                        <button
                          type="button"
                          className="secondary-button small-button"
                          onClick={() =>
                            changePrescriptionStatus(
                              row,
                              "cancel"
                            )
                          }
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

/* =========================================================
   PHARMACY MODULE
========================================================= */

export function PharmacyModule() {
  const resources = {
    medicines: useRemoteList(
      ENDPOINTS.pharmacyMedicines,
      ["medicines"]
    ),

    stock: useRemoteList(
      ENDPOINTS.pharmacyStock,
      ["stock", "stock_levels"]
    ),

    batches: useRemoteList(
      ENDPOINTS.pharmacyBatches,
      ["batches", "stock_batches"]
    ),

    movements: useRemoteList(
      ENDPOINTS.pharmacyMovements,
      ["movements", "stock_movements"]
    ),

    lowStock: useRemoteList(
      ENDPOINTS.pharmacyLowStock,
      ["alerts", "low_stock"]
    ),

    expiring: useRemoteList(
      ENDPOINTS.pharmacyExpiring,
      ["alerts", "batches"]
    ),

    expired: useRemoteList(
      ENDPOINTS.pharmacyExpired,
      ["alerts", "batches"]
    ),

    suppliers: useRemoteList(
      ENDPOINTS.pharmacySuppliers,
      ["suppliers"]
    )
  };

  const [activeTab, setActiveTab] = useState("stock");

  const tabs = [
    { id: "stock", label: "Stock levels" },
    { id: "medicines", label: "Medicines" },
    { id: "batches", label: "Stock batches" },
    { id: "movements", label: "Movements" },
    { id: "lowStock", label: "Low stock" },
    { id: "expiring", label: "Expiring" },
    { id: "expired", label: "Expired" },
    { id: "suppliers", label: "Suppliers" }
  ];

  const current = resources[activeTab];

  const refreshAll = () => {
    Object.values(resources).forEach(
      (resource) => resource.load()
    );
  };

  const columnsByTab = {
    stock: [
      {
        key: "medicine_name",
        label: "Medicine",
        render: (row) =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "quantity",
        label: "Available quantity",
        render: (row) =>
          row.available_quantity ??
          row.quantity ??
          row.total_quantity ??
          "—"
      },
      {
        key: "reorder_level",
        label: "Reorder level",
        render: (row) =>
          row.reorder_level ??
          row.medicine?.reorder_level ??
          "—"
      },
      {
        key: "stock_status",
        label: "Status",
        render: (row) => (
          <StatusPill
            value={
              row.stock_status ||
              row.status ||
              "available"
            }
          />
        )
      }
    ],

    medicines: [
      {
        key: "medicine_code",
        label: "Medicine code"
      },
      {
        key: "medicine_name",
        label: "Medicine"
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
        label: "Dosage form"
      },
      {
        key: "is_active",
        label: "Status",
        render: (row) => (
          <StatusPill
            value={
              row.is_active ? "active" : "inactive"
            }
          />
        )
      }
    ],

    batches: [
      {
        key: "batch_number",
        label: "Batch number"
      },
      {
        key: "medicine_name",
        label: "Medicine",
        render: (row) =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "quantity",
        label: "Quantity",
        render: (row) =>
          row.remaining_quantity ??
          row.quantity ??
          "—"
      },
      {
        key: "expiry_date",
        label: "Expiry date",
        render: (row) =>
          dateLabel(row.expiry_date)
      }
    ],

    movements: [
      {
        key: "movement_type",
        label: "Movement",
        render: (row) =>
          statusLabel(
            row.movement_type ||
            row.movement ||
            row.type
          )
      },
      {
        key: "medicine_name",
        label: "Medicine",
        render: (row) =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "quantity",
        label: "Quantity"
      },
      {
        key: "created_at",
        label: "Date",
        render: (row) =>
          dateLabel(row.created_at)
      }
    ],

    lowStock: [
      {
        key: "medicine_name",
        label: "Medicine",
        render: (row) =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "available_quantity",
        label: "Available",
        render: (row) =>
          row.available_quantity ??
          row.quantity ??
          "—"
      },
      {
        key: "reorder_level",
        label: "Reorder level"
      }
    ],

    expiring: [
      {
        key: "batch_number",
        label: "Batch"
      },
      {
        key: "medicine_name",
        label: "Medicine",
        render: (row) =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "expiry_date",
        label: "Expiry date",
        render: (row) =>
          dateLabel(row.expiry_date)
      },
      {
        key: "remaining_quantity",
        label: "Remaining quantity"
      }
    ],

    expired: [
      {
        key: "batch_number",
        label: "Batch"
      },
      {
        key: "medicine_name",
        label: "Medicine",
        render: (row) =>
          row.medicine_name ||
          row.medicine?.medicine_name ||
          "—"
      },
      {
        key: "expiry_date",
        label: "Expiry date",
        render: (row) =>
          dateLabel(row.expiry_date)
      },
      {
        key: "remaining_quantity",
        label: "Remaining quantity"
      }
    ],

    suppliers: [
      {
        key: "supplier_name",
        label: "Supplier"
      },
      {
        key: "contact_person",
        label: "Contact person"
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
        key: "is_active",
        label: "Status",
        render: (row) => (
          <StatusPill
            value={
              row.is_active ? "active" : "inactive"
            }
          />
        )
      }
    ]
  };

  return (
    <section className="module-page">
      <Header
        title="Pharmacy"
        description="Monitor hospital medicine inventory, stock batches, movements, suppliers and stock alerts."
        action="Refresh all"
        onAction={refreshAll}
      />

      <div className="module-tabs">
        {tabs.map((tab) => (
          <button
            type="button"
            key={tab.id}
            className={
              activeTab === tab.id
                ? "module-tab active"
                : "module-tab"
            }
            onClick={() =>
              setActiveTab(tab.id)
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      <Panel
        title={
          tabs.find((tab) => tab.id === activeTab)
            ?.label || "Pharmacy records"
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
            columns={
              columnsByTab[activeTab] || []
            }
            emptyMessage="No pharmacy records found for this section."
          />
        </StateMessage>
      </Panel>
    </section>
  );
}

/* =========================================================
   LABORATORY MODULE
========================================================= */

export function LaboratoryModule() {
  const requestsResource = useRemoteList(
    ENDPOINTS.laboratoryRequests,
    ["requests", "laboratory_requests"]
  );

  const resultsResource = useRemoteList(
    ENDPOINTS.laboratoryResults,
    ["results", "laboratory_results"]
  );

  const [activeTab, setActiveTab] =
    useState("requests");

  const current =
    activeTab === "requests"
      ? requestsResource
      : resultsResource;

  return (
    <section className="module-page">
      <Header
        title="Laboratory"
        description="Review laboratory requests and recorded test results for the active hospital."
      />

      <div className="module-tabs">
        <button
          type="button"
          className={
            activeTab === "requests"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() =>
            setActiveTab("requests")
          }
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
          onClick={() =>
            setActiveTab("results")
          }
        >
          Test results
        </button>
      </div>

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
          {activeTab === "requests" ? (
            <Table
              data={requestsResource.data}
              emptyMessage="No laboratory requests found."
              columns={[
                {
                  key: "request_number",
                  label: "Request"
                },
                {
                  key: "patient",
                  label: "Patient",
                  render: patientLabel
                },
                {
                  key: "test_name",
                  label: "Test",
                  render: (row) =>
                    row.test_name ||
                    row.test_type ||
                    row.test?.name ||
                    "—"
                },
                {
                  key: "priority",
                  label: "Priority",
                  render: (row) => (
                    <StatusPill
                      value={row.priority || "normal"}
                    />
                  )
                },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => (
                    <StatusPill
                      value={row.status}
                    />
                  )
                },
                {
                  key: "created_at",
                  label: "Requested",
                  render: (row) =>
                    dateLabel(row.created_at)
                }
              ]}
            />
          ) : (
            <Table
              data={resultsResource.data}
              emptyMessage="No laboratory results found."
              columns={[
                {
                  key: "result_number",
                  label: "Result"
                },
                {
                  key: "patient",
                  label: "Patient",
                  render: patientLabel
                },
                {
                  key: "test_name",
                  label: "Test",
                  render: (row) =>
                    row.test_name ||
                    row.test_type ||
                    row.test?.name ||
                    "—"
                },
                {
                  key: "result_status",
                  label: "Review status",
                  render: (row) => (
                    <StatusPill
                      value={
                        row.result_status ||
                        row.review_status ||
                        row.status
                      }
                    />
                  )
                },
                {
                  key: "created_at",
                  label: "Date",
                  render: (row) =>
                    dateLabel(row.created_at)
                }
              ]}
            />
          )}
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

  const isPatient =
    normalizedStatus(role) === "patient";

  const invoiceEndpoint = isPatient
    ? ENDPOINTS.myInvoices
    : ENDPOINTS.invoices;

  const invoicesResource = useRemoteList(
    invoiceEndpoint,
    ["invoices"]
  );

  const outstandingResource = useRemoteList(
    ENDPOINTS.outstanding,
    ["outstanding", "balances", "invoices"]
  );

  const [activeTab, setActiveTab] =
    useState("invoices");

  const [actionError, setActionError] =
    useState("");

  const current =
    activeTab === "invoices"
      ? invoicesResource
      : outstandingResource;

  const cancelInvoice = async (invoice) => {
    if (!invoice?.id) return;

    const status = normalizedStatus(
      invoice.invoice_status || invoice.status
    );

    if (
      ["paid", "cancelled", "fully_paid"].includes(
        status
      )
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Cancel invoice ${
        invoice.invoice_number || invoice.id
      }?`
    );

    if (!confirmed) return;

    setActionError("");

    try {
      await apiRequest(
        `${ENDPOINTS.invoices}/${encodeURIComponent(
          invoice.id
        )}/cancel`,
        {
          method: "PATCH"
        }
      );

      await invoicesResource.load();
      await outstandingResource.load();
    } catch (err) {
      setActionError(
        getError(err, "Unable to cancel invoice.")
      );
    }
  };

  return (
    <section className="module-page">
      <Header
        title="Billing"
        description={
          isPatient
            ? "View your hospital invoices and outstanding balances."
            : "Review hospital invoices and outstanding patient balances."
        }
      />

      <div className="module-tabs">
        <button
          type="button"
          className={
            activeTab === "invoices"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() =>
            setActiveTab("invoices")
          }
        >
          Invoices
        </button>

        <button
          type="button"
          className={
            activeTab === "outstanding"
              ? "module-tab active"
              : "module-tab"
          }
          onClick={() =>
            setActiveTab("outstanding")
          }
        >
          Outstanding balances
        </button>
      </div>

      {actionError && (
        <p className="form-error">
          {actionError}
        </p>
      )}

      <Panel
        title={
          activeTab === "invoices"
            ? "Invoice records"
            : "Outstanding balances"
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
            data={
              activeTab === "invoices"
                ? invoicesResource.data
                : outstandingResource.data
            }
            emptyMessage={
              activeTab === "invoices"
                ? "No invoices found."
                : "No outstanding balances found."
            }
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
                  currencyLabel(
                    row.total_amount ??
                    row.total ??
                    row.amount
                  )
              },
              {
                key: "amount_paid",
                label: "Paid",
                render: (row) =>
                  currencyLabel(
                    row.amount_paid ??
                    row.paid_amount ??
                    0
                  )
              },
              {
                key: "balance",
                label: "Outstanding",
                render: (row) =>
                  currencyLabel(
                    row.balance ??
                    row.outstanding_balance ??
                    row.remaining_balance ??
                    0
                  )
              },
              {
                key: "invoice_status",
                label: "Status",
                render: (row) => (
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
                key: "due_date",
                label: "Due date",
                render: (row) =>
                  dateLabel(row.due_date)
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  if (isPatient) return "—";

                  const status = normalizedStatus(
                    row.invoice_status || row.status
                  );

                  if (
                    ["paid", "cancelled", "fully_paid"].includes(
                      status
                    )
                  ) {
                    return "—";
                  }

                  return (
                    <button
                      type="button"
                      className="secondary-button small-button"
                      onClick={() =>
                        cancelInvoice(row)
                      }
                    >
                      Cancel invoice
                    </button>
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
