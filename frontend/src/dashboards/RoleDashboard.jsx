
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FileText,
  RefreshCw
} from "lucide-react";

import DashboardLayout from "../components/DashboardLayout";
import { apiRequest } from "../services/api";

const endpointLabels = {
  appointments: "Appointments",
  patients: "Patients",
  records: "Medical records",
  prescriptions: "Prescriptions",
  medicines: "Medicines",
  invoices: "Invoices",
  staff: "Staff",
  hospitals: "Hospitals",
  requests: "Laboratory requests",
  registration_requests: "Patient registration requests"
};

const RESPONSE_KEYS = [
  "data",
  "items",
  "results",
  "appointments",
  "patients",
  "records",
  "prescriptions",
  "medicines",
  "invoices",
  "staff",
  "hospitals",
  "requests",
  "registration_requests"
];

function extractRows(result) {
  if (Array.isArray(result)) {
    return result;
  }

  if (!result || typeof result !== "object") {
    return [];
  }

  for (const key of RESPONSE_KEYS) {
    if (Array.isArray(result[key])) {
      return result[key];
    }
  }

  return [];
}

function getCount(rows) {
  return Array.isArray(rows) ? rows.length : 0;
}

function getRecordName(row, sectionKey, index) {
  return (
    row.full_name ||
    row.patient_name ||
    row.medicine_name ||
    row.title ||
    row.invoice_number ||
    row.reference_number ||
    row.request_number ||
    row.name ||
    `${endpointLabels[sectionKey] || "Record"} ${index + 1}`
  );
}

function getRecordStatus(row) {
  return (
    row.status ||
    row.request_status ||
    row.registration_status ||
    row.appointment_status ||
    row.payment_status ||
    "Recorded"
  );
}

function getRecordDate(row) {
  return (
    row.appointment_date ||
    row.submitted_at ||
    row.created_at ||
    row.updated_at ||
    row.date ||
    ""
  );
}

function formatStatus(status) {
  return String(status)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDate(value) {
  if (!value) {
    return "Date not provided";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value).slice(0, 10);
  }

  return date.toLocaleDateString("en-KE", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export default function RoleDashboard({
  title,
  description,
  roleLabel,
  metrics = [],
  actions = [],
  sections = []
}) {
  const [resources, setResources] = useState({});
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const results = await Promise.allSettled(
        metrics.map(async (metric) => {
          const response = await apiRequest(metric.endpoint);

          return {
            key: metric.key,
            rows: extractRows(response)
          };
        })
      );

      const nextResources = {};
      const nextErrors = {};

      results.forEach((result, index) => {
        const metric = metrics[index];

        if (result.status === "fulfilled") {
          nextResources[result.value.key] = result.value.rows;
        } else {
          nextResources[metric.key] = [];
          nextErrors[metric.key] =
            result.reason?.message ||
            `Unable to load ${metric.label.toLowerCase()}.`;
        }
      });

      setResources(nextResources);
      setErrors(nextErrors);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [metrics]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const summary = useMemo(
    () =>
      metrics.map((metric) => ({
        ...metric,
        value: getCount(resources[metric.key] || [])
      })),
    [metrics, resources]
  );

  return (
    <DashboardLayout title={title}>
      <div className="dashboard-page-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>

        <button
          type="button"
          className="dashboard-refresh-button"
          onClick={() => loadDashboard(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={16}
            className={refreshing ? "dashboard-refresh-spinning" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      <div className="dashboard-welcome">
        <div>
          <span className="dashboard-eyebrow">
            {roleLabel}
          </span>

          <h2>Your healthcare workspace</h2>

          <p>
            Manage your daily activities and access the information
            available to your account.
          </p>
        </div>

        <div className="dashboard-welcome-icon">
          <Activity size={34} />
        </div>
      </div>

      <section className="dashboard-metrics">
        {summary.map((metric) => {
          const Icon = metric.icon || Activity;

          return (
            <article
              className="dashboard-metric-card"
              key={metric.key}
            >
              <div className="dashboard-metric-top">
                <span>{metric.label}</span>

                <div className="dashboard-metric-icon">
                  <Icon size={19} />
                </div>
              </div>

              <strong>
                {loading ? "..." : metric.value}
              </strong>

              <span className="dashboard-metric-caption">
                {errors[metric.key]
                  ? "Data currently unavailable"
                  : metric.caption || "Available records"}
              </span>
            </article>
          );
        })}
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h2>Quick actions</h2>
            <p>
              Shortcuts to your frequently used modules.
            </p>
          </div>
        </div>

        <div className="dashboard-action-grid">
          {actions.map((action) => {
            const Icon = action.icon || ArrowRight;

            return (
              <Link
                to={action.path}
                className="dashboard-action-card"
                key={action.path || action.label}
              >
                <div className="dashboard-action-icon">
                  <Icon size={20} />
                </div>

                <div>
                  <strong>{action.label}</strong>
                  <span>{action.description}</span>
                </div>

                <ArrowRight
                  size={17}
                  className="dashboard-action-arrow"
                />
              </Link>
            );
          })}
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading">
          <div>
            <h2>Workspace information</h2>
            <p>
              Current information retrieved from your hospital system.
            </p>
          </div>
        </div>

        {sections.map((section) => {
          const rows = resources[section.key] || [];
          const error = errors[section.key];

          return (
            <article
              className="dashboard-data-panel"
              key={section.key}
            >
              <div className="dashboard-data-heading">
                <div>
                  <h3>{section.title}</h3>
                  <p>{section.description}</p>
                </div>

                <span className="dashboard-record-count">
                  {loading
                    ? "Loading"
                    : `${rows.length} records`}
                </span>
              </div>

              {loading ? (
                <div className="dashboard-empty-state">
                  Loading {section.title.toLowerCase()}...
                </div>
              ) : error ? (
                <div className="dashboard-error-state">
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
              ) : rows.length === 0 ? (
                <div className="dashboard-empty-state">
                  <ClipboardList size={23} />

                  <strong>No records available</strong>

                  <span>
                    There is currently no information to display
                    in this section.
                  </span>
                </div>
              ) : (
                <div className="dashboard-record-list">
                  {rows.slice(0, 5).map((row, index) => {
                    const recordName = getRecordName(
                      row,
                      section.key,
                      index
                    );

                    const status = getRecordStatus(row);
                    const secondary = getRecordDate(row);

                    return (
                      <div
                        className="dashboard-record-row"
                        key={row.id || row.uuid || index}
                      >
                        <div className="dashboard-record-icon">
                          <FileText size={17} />
                        </div>

                        <div className="dashboard-record-details">
                          <strong>{recordName}</strong>

                          <span>
                            {formatDate(secondary)}
                          </span>
                        </div>

                        <span className="dashboard-status">
                          {formatStatus(status)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </section>

      <div className="dashboard-security-note">
        <CheckCircle2 size={17} />

        <span>
          Afya Smart displays information permitted for your assigned role.
          Access to patient and hospital records is controlled by your
          account permissions.
        </span>
      </div>
    </DashboardLayout>
  );
}
