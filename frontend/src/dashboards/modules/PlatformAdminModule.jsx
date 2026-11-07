
import { useCallback, useEffect, useMemo, useState } from "react";
import { platformAdminApi } from "../../services/api";
import "./PlatformAdminModule.css";

const STATUS_LABELS = {
  pending: "Pending approval",
  active: "Active",
  suspended: "Suspended",
  rejected: "Rejected"
};

const formatDate = (value) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not available";

  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium"
  }).format(date);
};

const getInitials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("") || "U";

const getErrorMessage = (error) =>
  error?.message || "Something went wrong. Please try again.";

function StatusBadge({ status }) {
  return (
    <span className={`platform-status platform-status-${status || "unknown"}`}>
      {STATUS_LABELS[status] || status || "Unknown"}
    </span>
  );
}

function StatCard({ label, value, description, icon }) {
  return (
    <article className="platform-stat-card">
      <div className="platform-stat-top">
        <span className="platform-stat-icon">{icon}</span>
        <span className="platform-stat-description">{description}</span>
      </div>
      <div className="platform-stat-value">{value}</div>
      <div className="platform-stat-label">{label}</div>
    </article>
  );
}

function EmptyState({ title, description }) {
  return (
    <div className="platform-empty-state">
      <div className="platform-empty-icon">⌕</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="platform-loading">
      <span className="platform-spinner" />
      <p>Loading platform information...</p>
    </div>
  );
}

function HospitalOverview({ hospital, onClose }) {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const loadOverview = async () => {
      setLoading(true);
      setError("");

      try {
        const result = await platformApi.hospitalOverview(hospital.id);

        if (!cancelled) {
          setOverview(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadOverview();

    return () => {
      cancelled = true;
    };
  }, [hospital.id]);

  const hospitalData = overview?.hospital || hospital;
  const membershipSummary = overview?.membership_summary;
  const departmentSummary = overview?.department_summary;

  return (
    <div className="platform-modal-backdrop" onMouseDown={onClose}>
      <section
        className="platform-overview-modal"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="platform-overview-title"
      >
        <div className="platform-modal-header">
          <div>
            <span className="platform-eyebrow">HOSPITAL OVERSIGHT</span>
            <h2 id="platform-overview-title">
              {hospitalData.name}
            </h2>
            <p>{hospitalData.county || "County not provided"}, Kenya</p>
          </div>
          <button
            className="platform-icon-button"
            onClick={onClose}
            aria-label="Close hospital overview"
          >
            ×
          </button>
        </div>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <div className="platform-alert platform-alert-error">
            {error}
          </div>
        ) : (
          <div className="platform-overview-content">
            <div className="platform-overview-summary">
              <div>
                <span>Hospital status</span>
                <StatusBadge status={hospitalData.status} />
              </div>
              <div>
                <span>Registered</span>
                <strong>{formatDate(hospitalData.created_at)}</strong>
              </div>
              <div>
                <span>Registration number</span>
                <strong>
                  {hospitalData.registration_number || "Not provided"}
                </strong>
              </div>
              <div>
                <span>Contact email</span>
                <strong>{hospitalData.email || "Not provided"}</strong>
              </div>
              <div>
                <span>Phone number</span>
                <strong>{hospitalData.phone || "Not provided"}</strong>
              </div>
              <div>
                <span>Address</span>
                <strong>{hospitalData.address || "Not provided"}</strong>
              </div>
            </div>

            <div className="platform-overview-stat-grid">
              <div className="platform-overview-stat">
                <strong>{membershipSummary?.total ?? 0}</strong>
                <span>Total memberships</span>
              </div>
              <div className="platform-overview-stat">
                <strong>{membershipSummary?.by_status?.active ?? 0}</strong>
                <span>Active memberships</span>
              </div>
              <div className="platform-overview-stat">
                <strong>{departmentSummary?.total ?? 0}</strong>
                <span>Departments</span>
              </div>
              <div className="platform-overview-stat">
                <strong>{departmentSummary?.active ?? 0}</strong>
                <span>Active departments</span>
              </div>
            </div>

            <div className="platform-overview-section">
              <h3>Membership breakdown</h3>
              <div className="platform-breakdown">
                {Object.entries(
                  membershipSummary?.by_status || {}
                ).map(([status, count]) => (
                  <div className="platform-breakdown-row" key={status}>
                    <span>{STATUS_LABELS[status] || status}</span>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="platform-overview-section">
              <h3>Departments</h3>
              {overview.departments?.length ? (
                <div className="platform-department-list">
                  {overview.departments.map((department) => (
                    <div
                      className="platform-department-row"
                      key={department.id}
                    >
                      <div>
                        <strong>{department.name}</strong>
                        <span>{department.code || "No department code"}</span>
                      </div>
                      <StatusBadge status={department.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="platform-muted">
                  No departments have been registered.
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function AssignAdministratorModal({ onClose, onAssigned }) {
  const [profileId, setProfileId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();

    if (!profileId.trim()) {
      setError("Enter the user's profile ID.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await platformApi.assignAdministrator(profileId.trim());
      await onAssigned();
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="platform-modal-backdrop" onMouseDown={onClose}>
      <section
        className="platform-form-modal"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="platform-assign-title"
      >
        <div className="platform-modal-header">
          <div>
            <span className="platform-eyebrow">ACCESS MANAGEMENT</span>
            <h2 id="platform-assign-title">
              Assign platform administrator
            </h2>
            <p>Grant platform-level administration access.</p>
          </div>
          <button
            className="platform-icon-button"
            onClick={onClose}
            aria-label="Close assignment form"
          >
            ×
          </button>
        </div>

        <form onSubmit={submit} className="platform-form">
          <label htmlFor="platform-profile-id">
            User profile ID
          </label>
          <input
            id="platform-profile-id"
            value={profileId}
            onChange={(event) => setProfileId(event.target.value)}
            placeholder="Enter the user's UUID"
            autoComplete="off"
          />
          <p className="platform-field-help">
            Use the profile ID from the user's Afya Smart profile.
            This is not their email address.
          </p>

          {error && (
            <div className="platform-alert platform-alert-error">
              {error}
            </div>
          )}

          <div className="platform-modal-actions">
            <button
              type="button"
              className="platform-button platform-button-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="platform-button platform-button-primary"
              disabled={submitting}
            >
              {submitting ? "Assigning..." : "Assign administrator"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function PlatformAdminModule() {
  const [activeTab, setActiveTab] = useState("hospitals");
  const [hospitals, setHospitals] = useState([]);
  const [administrators, setAdministrators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [county, setCounty] = useState("");
  const [status, setStatus] = useState("");
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionId, setActionId] = useState("");

  const loadHospitals = useCallback(async () => {
    const result = await platformApi.hospitals({
      status,
      county,
      search,
      limit: 100,
      offset: 0
    });

    setHospitals(Array.isArray(result) ? result : []);
  }, [status, county, search]);

  const loadAdministrators = useCallback(async () => {
    const result = await platformApi.administrators({
      limit: 100,
      offset: 0
    });

    setAdministrators(Array.isArray(result) ? result : []);
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      await Promise.all([
        loadHospitals(),
        loadAdministrators()
      ]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [loadHospitals, loadAdministrators]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const refresh = async () => {
    setRefreshing(true);
    setError("");
    setNotice("");

    try {
      await Promise.all([
        loadHospitals(),
        loadAdministrators()
      ]);
      setNotice("Platform information refreshed.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  const counts = useMemo(() => ({
    total: hospitals.length,
    pending: hospitals.filter((item) => item.status === "pending").length,
    active: hospitals.filter((item) => item.status === "active").length,
    suspended: hospitals.filter((item) => item.status === "suspended").length,
    rejected: hospitals.filter((item) => item.status === "rejected").length
  }), [hospitals]);

  const handleHospitalAction = async (hospital, action) => {
    const messages = {
      approve: `Approve ${hospital.name}?`,
      reject: `Reject ${hospital.name}'s registration?`,
      suspend: `Suspend ${hospital.name}?`,
      reactivate: `Reactivate ${hospital.name}?`
    };

    if (!window.confirm(messages[action] || "Continue with this action?")) {
      return;
    }

    setActionId(`${hospital.id}-${action}`);
    setError("");
    setNotice("");

    try {
      await platformApi.reviewHospital(hospital.id, action);
      await loadHospitals();
      setNotice(`${hospital.name} status updated successfully.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionId("");
    }
  };

  const handleRemoveAdministrator = async (administrator) => {
    const profile = administrator.profile;
    const profileId = administrator.profile_id;

    if (!window.confirm(
      `Revoke platform administrator access from ${
        profile?.full_name || profileId
      }?`
    )) {
      return;
    }

    setActionId(profileId);
    setError("");
    setNotice("");

    try {
      await platformApi.removeAdministrator(profileId);
      await loadAdministrators();
      setNotice("Platform administrator access revoked.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionId("");
    }
  };

  const renderHospitalActions = (hospital) => {
    const busy = actionId.startsWith(`${hospital.id}-`);

    return (
      <div className="platform-table-actions">
        <button
          className="platform-button platform-button-small platform-button-secondary"
          onClick={() => setSelectedHospital(hospital)}
        >
          View
        </button>

        {hospital.status === "pending" && (
          <>
            <button
              className="platform-button platform-button-small platform-button-primary"
              disabled={busy}
              onClick={() => handleHospitalAction(hospital, "approve")}
            >
              {actionId === `${hospital.id}-approve` ? "Approving..." : "Approve"}
            </button>
            <button
              className="platform-button platform-button-small platform-button-danger"
              disabled={busy}
              onClick={() => handleHospitalAction(hospital, "reject")}
            >
              Reject
            </button>
          </>
        )}

        {hospital.status === "active" && (
          <button
            className="platform-button platform-button-small platform-button-danger"
            disabled={busy}
            onClick={() => handleHospitalAction(hospital, "suspend")}
          >
            {actionId === `${hospital.id}-suspend` ? "Suspending..." : "Suspend"}
          </button>
        )}

        {hospital.status === "suspended" && (
          <button
            className="platform-button platform-button-small platform-button-primary"
            disabled={busy}
            onClick={() => handleHospitalAction(hospital, "reactivate")}
          >
            {actionId === `${hospital.id}-reactivate` ? "Reactivating..." : "Reactivate"}
          </button>
        )}
      </div>
    );
  };

  return (
    <main className="platform-admin-page">
      <header className="platform-page-header">
        <div>
          <span className="platform-eyebrow">AFYA SMART · PLATFORM CONTROL</span>
          <h1>Platform administration</h1>
          <p>
            Manage hospital registrations, platform access and
            overall platform operations.
          </p>
        </div>

        <button
          className="platform-button platform-button-secondary"
          onClick={refresh}
          disabled={refreshing || loading}
        >
          <span className={refreshing ? "platform-refresh-spin" : ""}>↻</span>
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      {error && (
        <div className="platform-alert platform-alert-error">
          {error}
        </div>
      )}

      {notice && (
        <div className="platform-alert platform-alert-success">
          {notice}
        </div>
      )}

      <section className="platform-stats-grid">
        <StatCard
          label="Registered hospitals"
          value={counts.total}
          description="Current results"
          icon="H"
        />
        <StatCard
          label="Awaiting approval"
          value={counts.pending}
          description="Requires review"
          icon="P"
        />
        <StatCard
          label="Active hospitals"
          value={counts.active}
          description="Approved"
          icon="A"
        />
        <StatCard
          label="Platform administrators"
          value={administrators.length}
          description="Access assignments"
          icon="S"
        />
      </section>

      <section className="platform-workspace">
        <div className="platform-workspace-header">
          <div>
            <h2>Platform management</h2>
            <p>Manage hospitals and platform administrator access.</p>
          </div>

          <div className="platform-tabs" role="tablist">
            <button
              className={activeTab === "hospitals" ? "active" : ""}
              onClick={() => setActiveTab("hospitals")}
              role="tab"
              aria-selected={activeTab === "hospitals"}
            >
              Hospitals
            </button>
            <button
              className={activeTab === "administrators" ? "active" : ""}
              onClick={() => setActiveTab("administrators")}
              role="tab"
              aria-selected={activeTab === "administrators"}
            >
              Administrators
            </button>
          </div>
        </div>

        {activeTab === "hospitals" && (
          <>
            <div className="platform-filter-bar">
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search hospitals by name..."
                aria-label="Search hospitals"
              />

              <input
                type="text"
                value={county}
                onChange={(event) => setCounty(event.target.value)}
                placeholder="Filter by county"
                aria-label="Filter by county"
              />

              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                aria-label="Filter by hospital status"
              >
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <div className="platform-status-summary">
              <span>{counts.pending} pending</span>
              <span>{counts.active} active</span>
              <span>{counts.suspended} suspended</span>
              <span>{counts.rejected} rejected</span>
            </div>

            {loading ? (
              <LoadingState />
            ) : hospitals.length === 0 ? (
              <EmptyState
                title="No hospitals found"
                description="There are no hospitals matching the current filters."
              />
            ) : (
              <div className="platform-table-wrap">
                <table className="platform-table">
                  <thead>
                    <tr>
                      <th>Hospital</th>
                      <th>Location</th>
                      <th>Registration</th>
                      <th>Date registered</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hospitals.map((hospital) => (
                      <tr key={hospital.id}>
                        <td>
                          <div className="platform-hospital-cell">
                            <div className="platform-avatar">
                              {getInitials(hospital.name)}
                            </div>
                            <div>
                              <strong>{hospital.name}</strong>
                              <span>{hospital.email || "No email provided"}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {hospital.county || "Not provided"}
                        </td>
                        <td>
                          {hospital.registration_number || "Not provided"}
                        </td>
                        <td>{formatDate(hospital.created_at)}</td>
                        <td>
                          <StatusBadge status={hospital.status} />
                        </td>
                        <td>{renderHospitalActions(hospital)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {activeTab === "administrators" && (
          <div className="platform-administrators-section">
            <div className="platform-section-toolbar">
              <div>
                <h3>Platform administrators</h3>
                <p>
                  People with platform-level access to Afya Smart.
                </p>
              </div>
              <button
                className="platform-button platform-button-primary"
                onClick={() => setShowAssignModal(true)}
              >
                + Assign administrator
              </button>
            </div>

            {loading ? (
              <LoadingState />
            ) : administrators.length === 0 ? (
              <EmptyState
                title="No administrators found"
                description="No platform administrator assignments were returned."
              />
            ) : (
              <div className="platform-admin-list">
                {administrators.map((administrator) => {
                  const profile = administrator.profile || {};
                  const profileId = administrator.profile_id;

                  return (
                    <article
                      className="platform-admin-card"
                      key={profileId}
                    >
                      <div className="platform-admin-identity">
                        <div className="platform-avatar platform-avatar-large">
                          {getInitials(profile.full_name)}
                        </div>
                        <div>
                          <strong>
                            {profile.full_name || "Unknown user"}
                          </strong>
                          <span>{profile.phone || "No phone number"}</span>
                          <small>Profile ID: {profileId}</small>
                        </div>
                      </div>

                      <div className="platform-admin-meta">
                        <StatusBadge
                          status={
                            profile.account_status === "active" ||
                            profile.account_status === "verified"
                              ? "active"
                              : "suspended"
                          }
                        />
                        <span>
                          Assigned {formatDate(administrator.created_at)}
                        </span>
                      </div>

                      <button
                        className="platform-button platform-button-small platform-button-danger"
                        disabled={actionId === profileId}
                        onClick={() =>
                          handleRemoveAdministrator(administrator)
                        }
                      >
                        {actionId === profileId ? "Removing..." : "Revoke access"}
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      <footer className="platform-page-footer">
        <span>Afya Smart Platform Administration</span>
        <span>Platform-level access controls</span>
      </footer>

      {selectedHospital && (
        <HospitalOverview
          hospital={selectedHospital}
          onClose={() => setSelectedHospital(null)}
        />
      )}

      {showAssignModal && (
        <AssignAdministratorModal
          onClose={() => setShowAssignModal(false)}
          onAssigned={loadAdministrators}
        />
      )}
    </main>
  );
}
