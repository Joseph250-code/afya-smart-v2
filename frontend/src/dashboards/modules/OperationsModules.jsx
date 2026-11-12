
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
  payments: "/api/payments/history",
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
    "payments",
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
          className="secondary-button"
          onClick={onAction}
        >
          {action}
        </button>
      )}
    </div>
  );
}

function Panel({
  title,
  children,
  action,
  onAction
}) {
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

function StatusPill({ value }) {
  const status = normalizedStatus(value);

  return (
    <span
      className={`status-pill status-${status}`}
    >
      {statusLabel(value)}
    </span>
  );
}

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
            {columns.map((column) => (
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
                {columns.map((column) => (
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

function Field({
  label,
  children,
  required = false
}) {
  return (
    <label className="module-field">
      <span>
        {label}
        {required && " *"}
      </span>

      {children}
    </label>
  );
}

function FormActions({
  loading,
  onCancel,
  submitLabel = "Save"
}) {
  return (
    <div className="module-form-actions">
      {onCancel && (
        <button
          type="button"
          className="secondary-button"
          onClick={onCancel}
          disabled={loading}
        >
          Cancel
        </button>
      )}

      <button
        type="submit"
        className="primary-button"
        disabled={loading}
      >
        {loading ? "Saving..." : submitLabel}
      </button>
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
      recordsResource.data.filter(
        (record) =>
          normalizedStatus(record.record_status) === "finalized" &&
          record.appointment_id
      ),
    [recordsResource.data]
  );

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const updateMedicine = (index, field, value) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [field]: value
            }
          : item
      )
    }));
  };

  const addMedicine = () => {
    setForm((current) => ({
      ...current,
      items: [
        ...current.items,
        emptyMedicine()
      ]
    }));
  };

  const removeMedicine = (index) => {
    setForm((current) => ({
      ...current,
      items: current.items.filter(
        (_, itemIndex) => itemIndex !== index
      )
    }));
  };

  const submitPrescription = async (event) => {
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
        (record) =>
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
        items: form.items.map((item) => ({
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
      setError(
        getError(err, "Unable to create prescription.")
      );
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
            setFormOpen((value) => !value);
            setError("");
          }}
        >
          {formOpen && (
            <form
              className="module-form"
              onSubmit={submitPrescription}
            >
              <Field
                label="Finalized medical record"
                required
              >
                <select
                  name="medical_record_id"
                  value={form.medical_record_id}
                  onChange={updateForm}
                  required
                >
                  <option value="">
                    Select finalized medical record
                  </option>

                  {finalizedRecords.map((record) => (
                    <option
                      key={record.id}
                      value={record.id}
                    >
                      {patientLabel(record)} · {record.diagnosis || "Consultation"}
                    </option>
                  ))}
                </select>
              </Field>

              {recordsResource.loading ? (
                <p>Loading medical records...</p>
              ) : finalizedRecords.length === 0 ? (
                <p className="module-help">
                  No finalized medical records are available. Finalize a medical record linked to an appointment before prescribing.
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
                <div
                  className="module-panel"
                  key={index}
                >
                  <h3>Medication {index + 1}</h3>

                  <div className="module-form-grid">
                    <Field label="Medicine name" required>
                      <input
                        value={item.medicine_name}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "medicine_name",
                            event.target.value
                          )
                        }
                        required
                      />
                    </Field>

                    <Field label="Strength">
                      <input
                        value={item.strength}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "strength",
                            event.target.value
                          )
                        }
                      />
                    </Field>

                    <Field label="Dosage" required>
                      <input
                        value={item.dosage}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "dosage",
                            event.target.value
                          )
                        }
                        required
                      />
                    </Field>

                    <Field label="Route">
                      <select
                        value={item.route}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "route",
                            event.target.value
                          )
                        }
                      >
                        <option value="oral">Oral</option>
                        <option value="topical">Topical</option>
                        <option value="injection">Injection</option>
                        <option value="inhalation">Inhalation</option>
                        <option value="other">Other</option>
                      </select>
                    </Field>

                    <Field label="Frequency" required>
                      <input
                        value={item.frequency}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "frequency",
                            event.target.value
                          )
                        }
                        required
                      />
                    </Field>

                    <Field label="Duration (days)" required>
                      <input
                        type="number"
                        min="1"
                        value={item.duration_days}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "duration_days",
                            event.target.value
                          )
                        }
                        required
                      />
                    </Field>

                    <Field label="Quantity" required>
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "quantity",
                            event.target.value
                          )
                        }
                        required
                      />
                    </Field>

                    <Field label="Instructions">
                      <textarea
                        value={item.instructions}
                        onChange={(event) =>
                          updateMedicine(
                            index,
                            "instructions",
                            event.target.value
                          )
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
                loading={saving}
                onCancel={() => setFormOpen(false)}
                submitLabel="Create prescription"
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
                render: (row) => dateLabel(row.created_at)
              },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <StatusPill value={row.status || row.prescription_status} />
                )
              },
              {
                key: "pharmacy_status",
                label: "Pharmacy status",
                render: (row) => (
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
  const resources = {
    medicines: useRemoteList(
      ENDPOINTS.pharmacyMedicines,
      ["medicines"]
    ),

    suppliers: useRemoteList(
      ENDPOINTS.pharmacySuppliers,
      ["suppliers"]
    ),

    stock: useRemoteList(
      ENDPOINTS.pharmacyStock,
      ["stock", "items"]
    ),

    batches: useRemoteList(
      ENDPOINTS.pharmacyBatches,
      ["batches"]
    ),

    movements: useRemoteList(
      ENDPOINTS.pharmacyMovements,
      ["movements"]
    ),

    lowStock: useRemoteList(
      ENDPOINTS.pharmacyLowStock,
      ["alerts", "items"]
    ),

    expiring: useRemoteList(
      ENDPOINTS.pharmacyExpiring,
      ["alerts", "batches"]
    ),

    expired: useRemoteList(
      ENDPOINTS.pharmacyExpired,
      ["alerts", "batches"]
    )
  };

  const [activeTab, setActiveTab] =
    useState("stock");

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

  const columns = useMemo(() => {
    if (activeTab === "medicines") {
      return [
        {
          key: "medicine_name",
          label: "Medicine",
          render: (row) =>
            row.medicine_name || row.name || "—"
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
          render: (row) => (
            <StatusPill value={row.status || "active"} />
          )
        }
      ];
    }

    if (activeTab === "suppliers") {
      return [
        {
          key: "supplier_name",
          label: "Supplier",
          render: (row) =>
            row.supplier_name || row.name || "—"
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
          key: "status",
          label: "Status",
          render: (row) => (
            <StatusPill value={row.status || "active"} />
          )
        }
      ];
    }

    if (activeTab === "batches") {
      return [
        {
          key: "batch_number",
          label: "Batch"
        },
        {
          key: "medicine_name",
          label: "Medicine"
        },
        {
          key: "quantity_remaining",
          label: "Remaining"
        },
        {
          key: "expiry_date",
          label: "Expiry",
          render: (row) => dateLabel(row.expiry_date)
        },
        {
          key: "status",
          label: "Status",
          render: (row) => (
            <StatusPill value={row.status || "available"} />
          )
        }
      ];
    }

    if (activeTab === "movements") {
      return [
        {
          key: "created_at",
          label: "Date",
          render: (row) => dateLabel(row.created_at)
        },
        {
          key: "medicine_name",
          label: "Medicine"
        },
        {
          key: "movement_type",
          label: "Movement",
          render: (row) => statusLabel(row.movement_type)
        },
        {
          key: "quantity",
          label: "Quantity"
        },
        {
          key: "reference",
          label: "Reference"
        }
      ];
    }

    if (activeTab === "lowStock") {
      return [
        {
          key: "medicine_name",
          label: "Medicine"
        },
        {
          key: "quantity_available",
          label: "Available"
        },
        {
          key: "reorder_level",
          label: "Reorder level"
        },
        {
          key: "status",
          label: "Status",
          render: () => (
            <StatusPill value="low_stock" />
          )
        }
      ];
    }

    if (
      activeTab === "expiring" ||
      activeTab === "expired"
    ) {
      return [
        {
          key: "batch_number",
          label: "Batch"
        },
        {
          key: "medicine_name",
          label: "Medicine"
        },
        {
          key: "expiry_date",
          label: "Expiry",
          render: (row) => dateLabel(row.expiry_date)
        },
        {
          key: "quantity_remaining",
          label: "Remaining"
        }
      ];
    }

    return [
      {
        key: "medicine_name",
        label: "Medicine"
      },
      {
        key: "quantity_available",
        label: "Available"
      },
      {
        key: "reorder_level",
        label: "Reorder level"
      },
      {
        key: "status",
        label: "Status",
        render: (row) => (
          <StatusPill value={row.status || "available"} />
        )
      }
    ];
  }, [activeTab]);

  return (
    <section className="module-page">
      <Header
        title="Pharmacy"
        description="Manage medicine inventory, stock batches, suppliers and stock movements."
      />

      <div className="module-tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={
              activeTab === key
                ? "module-tab active"
                : "module-tab"
            }
            onClick={() => setActiveTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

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
        description="Review laboratory requests and recorded test results."
      />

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
          Results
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
          <Table
            data={current.data}
            emptyMessage="No laboratory records found."
            columns={
              activeTab === "requests"
                ? [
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
                      label: "Test"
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
                        <StatusPill value={row.status} />
                      )
                    }
                  ]
                : [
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
                      label: "Test"
                    },
                    {
                      key: "result_status",
                      label: "Result status",
                      render: (row) => (
                        <StatusPill value={row.result_status || row.status} />
                      )
                    },
                    {
                      key: "created_at",
                      label: "Date",
                      render: (row) => dateLabel(row.created_at)
                    }
                  ]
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

  const paymentsResource = useRemoteList(
    ENDPOINTS.payments,
    ["payments"]
  );

  const [activeTab, setActiveTab] =
    useState("invoices");

  const [actionError, setActionError] =
    useState("");

  const [actionLoading, setActionLoading] =
    useState("");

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
    setActionLoading(`invoice:${invoice.id}`);

    try {
      await apiRequest(
        `${ENDPOINTS.invoices}/${encodeURIComponent(
          invoice.id
        )}/cancel`,
        {
          method: "PATCH"
        }
      );

      await Promise.all([
        invoicesResource.load(),
        outstandingResource.load()
      ]);
    } catch (err) {
      setActionError(
        getError(err, "Unable to cancel invoice.")
      );
    } finally {
      setActionLoading("");
    }
  };

  const confirmCashPayment = async (payment) => {
    if (!payment?.id) {
      setActionError(
        "Payment ID is missing. Refresh the payment list."
      );
      return;
    }

    if (
      normalizedStatus(payment.payment_method) !== "cash"
    ) {
      setActionError(
        "Only cash payments can be confirmed here."
      );
      return;
    }

    if (
      normalizedStatus(payment.payment_status) === "paid"
    ) {
      setActionError(
        "This payment has already been settled."
      );
      return;
    }

    if (
      normalizedStatus(payment.payment_status) !== "pending"
    ) {
      setActionError(
        `This cash payment is ${statusLabel(payment.payment_status).toLowerCase()} and cannot be confirmed.`
      );
      return;
    }

    const confirmed = window.confirm(
      `Confirm that ${currencyLabel(payment.amount)} was physically received for this payment? This will settle the linked invoice.`
    );

    if (!confirmed) return;

    setActionError("");
    setActionLoading(`cash:${payment.id}`);

    try {
      await apiRequest(
        `/api/payments/${encodeURIComponent(payment.id)}/cash/confirm`,
        {
          method: "POST",
          body: {}
        }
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

  return (
    <section className="module-page">
      <Header
        title="Billing"
        description={
          isPatient
            ? "View your hospital invoices and outstanding balances."
            : "Review invoices, outstanding balances and recorded payments."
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

        {!isPatient && (
          <button
            type="button"
            className={
              activeTab === "payments"
                ? "module-tab active"
                : "module-tab"
            }
            onClick={() =>
              setActiveTab("payments")
            }
          >
            Payments
          </button>
        )}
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
            : activeTab === "outstanding"
              ? "Outstanding balances"
              : "Payment records"
        }
        action="Refresh"
        onAction={
          activeTab === "invoices"
            ? invoicesResource.load
            : activeTab === "outstanding"
              ? outstandingResource.load
              : paymentsResource.load
        }
      >
        <StateMessage
          loading={current.loading}
          error={current.error}
          onRetry={current.load}
        >
          {activeTab === "payments" ? (
            <Table
              data={paymentsResource.data}
              emptyMessage="No payment records found."
              columns={[
                {
                  key: "created_at",
                  label: "Date",
                  render: (row) => dateLabel(row.created_at)
                },
                {
                  key: "patient",
                  label: "Patient",
                  render: patientLabel
                },
                {
                  key: "amount",
                  label: "Amount",
                  render: (row) => currencyLabel(row.amount)
                },
                {
                  key: "payment_method",
                  label: "Method",
                  render: (row) => statusLabel(row.payment_method)
                },
                {
                  key: "payment_status",
                  label: "Payment status",
                  render: (row) => (
                    <StatusPill value={row.payment_status || "pending"} />
                  )
                },
                {
                  key: "actions",
                  label: "Actions",
                  render: (row) => {
                    const status = normalizedStatus(
                      row.payment_status
                    );

                    const method = normalizedStatus(
                      row.payment_method
                    );

                    const busy =
                      actionLoading === `cash:${row.id}`;

                    if (
                      method !== "cash" ||
                      status !== "pending"
                    ) {
                      return "—";
                    }

                    return (
                      <button
                        type="button"
                        className="primary-button small-button"
                        disabled={Boolean(actionLoading)}
                        onClick={() =>
                          confirmCashPayment(row)
                        }
                      >
                        {busy
                          ? "Confirming..."
                          : "Confirm cash received"}
                      </button>
                    );
                  }
                }
              ]}
            />
          ) : (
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
                        disabled={Boolean(actionLoading)}
                        onClick={() =>
                          cancelInvoice(row)
                        }
                      >
                        {actionLoading === `invoice:${row.id}`
                          ? "Cancelling..."
                          : "Cancel invoice"}
                      </button>
                    );
                  }
                }
              ]}
            />
          )}
        </StateMessage>
      </Panel>
    </section>
  );
}
