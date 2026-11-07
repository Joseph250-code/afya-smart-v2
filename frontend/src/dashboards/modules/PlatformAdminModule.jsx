import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest, platformAdminApi } from "../../services/api";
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
  return new Intl.DateTimeFormat("en-KE", { dateStyle: "medium" }).format(date);
};

const getInitials = (name = "") =>
  name.split(" ").filter(Boolean).slice(0, 2)
    .map((part) => part[0].toUpperCase()).join("") || "U";

const getErrorMessage = (error) =>
  error?.message || "Something went wrong. Please try again.";

const unwrapData = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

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
            <h2 id="platform-overview-title">{hospital.name}</h2>
            <p>{hospital.county || "County not provided"}, Kenya</p>
          </div>
          <button className="platform-icon-button" onClick={onClose} aria-label="Close hospital overview">
            ×
          </button>
        </div>

        <div className="platform-overview-content">
          <div className="platform-overview-summary">
            <div><span>Hospital status</span><StatusBadge status={hospital.status} /></div>
            <div><span>Registered</span><strong>{formatDate(hospital.created_at)}</strong></div>
            <div><span>Registration number</span><strong>{hospital.registration_number || "Not provided"}</strong></div>
            <div><span>Contact email</span><strong>{hospital.email || "Not provided"}</strong></div>
            <div><span>Phone number</span><strong>{hospital.phone || "Not provided"}</strong></div>
            <div><span>Address</span><strong>{hospital.address || "Not provided"}</strong></div>
          </div>
          <div className="platform-overview-section">
            <h3>Hospital information</h3>
            <p className="platform-muted">
              This overview displays the hospital details returned by the platform hospitals endpoint.
              Membership and department statistics are not currently provided by that endpoint.
            </p>
          </div>
        </div>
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
    const id = profileId.trim();
    if (!id) {
      setError("Enter the user's profile ID.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await platformAdminApi.assignPlatformAdmin({ profile_id: id });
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
            <h2 id="platform-assign-title">Assign platform administrator</h2>
            <p>Grant platform-level administration access.</p>
          </div>
          <button className="platform-icon-button" onClick={onClose} aria-label="Close assignment form">×</button>
        </div>

        <form onSubmit={submit} className="platform-form">
          <label htmlFor="platform-profile-id">User profile ID</label>
          <input
            id="platform-profile-id"
            value={profileId}
            onChange={(event) => setProfileId(event.target.value)}
            placeholder="Enter the user's UUID"
            autoComplete="off"
            required
          />
          <p className="platform-field-help">
            Use the profile ID from the user's Afya Smart profile. This is not their email address.
          </p>
          {error && <div className="platform-alert platform-alert-error">{error}</div>}
          <div className="platform-modal-actions">
            <button type="button" className="platform-button platform-button-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="platform-button platform-button-primary" disabled={submitting}>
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
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    const result = await platformAdminApi.getHospitals(query);
    setHospitals(unwrapData(result));
  }, [status]);

  const loadAdministrators = useCallback(async () => {
    const result = await platformAdminApi.getPlatformAdmins();
    setAdministrators(unwrapData(result));
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadHospitals(), loadAdministrators()]);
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
      await Promise.all([loadHospitals(), loadAdministrators()]);
      setNotice("Platform information refreshed.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setRefreshing(false);
    }
  };

  const filteredHospitals = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    const countyTerm = county.trim().toLowerCase();
    return hospitals.filter((hospital) => {
      const matchesSearch = !searchTerm ||
        [hospital.name, hospital.email, hospital.registration_number]
          .some((value) => String(value || "").toLowerCase().includes(searchTerm));
      const matchesCounty = !countyTerm ||
        String(hospital.county || "").toLowerCase().includes(countyTerm);
      return matchesSearch && matchesCounty;
    });
  }, [hospitals, search, county]);

  const counts = useMemo(() => ({
    total: hospitals.length,
    pending: hospitals.filter((item) => item.status === "pending").length,
    active: hospitals.filter((item) => item.status === "active").length,
    suspended: hospitals.filter((item) => item.status === "suspended").length,
    rejected: hospitals.filter((item) => item.status === "rejected").length
  }), [hospitals]);

  const handleHospitalAction = async (hospital, action) => {
    const nextStatus = {
      approve: "active",
      reject: "rejected",
      suspend: "suspended",
      reactivate: "active"
    }[action];

    const messages = {
      approve: `Approve ${hospital.name}?`,
      reject: `Reject ${hospital.name}'s registration?`,
      suspend: `Suspend ${hospital.name}?`,
      reactivate: `Reactivate ${hospital.name}?`
    };

    if (!nextStatus || !window.confirm(messages[action] || "Continue with this action?")) return;

    const currentAction = `${hospital.id}-${action}`;
    setActionId(currentAction);
    setError("");
    setNotice("");

    try {
      // The Flask route accepts PATCH /api/platform/hospitals/:id/status with { status }.
      await apiRequest(`/api/platform/hospitals/${hospital.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus })
      });
      await loadHospitals();
      setNotice(`${hospital.name} status updated successfully.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setActionId("");
    }
  };

  const handleRemoveAdministrator = async (administrator) => {
    const profile = administrator.profile || {};
    const profileId = administrator.profile_id;
    if (!profileId) {
      setError("This administrator record does not contain a profile ID.");
      return;
    }

    if (!window.confirm(
      `Revoke platform administrator access from ${profile.full_name || profileId}?`
    )) return;

    setActionId(profileId);
    setError("");
    setNotice("");
    try {
      await platformAdminApi.removePlatformAdmin(profileId);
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
              {actionId === `${hospital.id}-reject` ? "Rejecting..." : "Reject"}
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
          <p>Manage hospital registrations, platform access and overall platform operations.</p>
        </div>
        <button className="platform-button platform-button-secondary" onClick={refresh} disabled={refreshing || loading}>
          <span className={refreshing ? "platform-refresh-spin" : ""}>↻</span>
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </header>

      {error && <div className="platform-alert platform-alert-error">{error}</div>}
      {notice && <div className="platform-alert platform-alert-success">{notice}</div>}

      <section className="platform-stats-grid">
        <StatCard label="Registered hospitals" value={counts.total} description="Current results" icon="H" />
        <StatCard label="Awaiting approval" value={counts.pending} description="Requires review" icon="P" />
        <StatCard label="Active hospitals" value={counts.active} description="Approved" icon="A" />
        <StatCard label="Platform administrators" value={administrators.length} description="Access assignments" icon="S" />
      </section>

      <section className="platform-workspace">
        <div className="platform-workspace-header">
          <div>
            <h2>Platform management</h2>
            <p>Manage hospitals and platform administrator access.</p>
          </div>
          <div className="platform-tabs" role="tablist">
            <button className={activeTab === "hospitals" ? "active" : ""} onClick={() => setActiveTab("hospitals")} role="tab" aria-selected={activeTab === "hospitals"}>
              Hospitals
            </button>
            <button className={activeTab === "administrators" ? "active" : ""} onClick={() => setActiveTab("administrators")} role="tab" aria-selected={activeTab === "administrators"}>
              Administrators
            </button>
          </div>
        </div>

        {activeTab === "hospitals" && (
          <>
            <div className="platform-filter-bar">
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hospitals by name..." aria-label="Search hospitals" />
              <input type="text" value={county} onChange={(event) => setCounty(event.target.value)} placeholder="Filter by county" aria-label="Filter by county" />
              <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by hospital status">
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

            {loading ? <LoadingState /> : filteredHospitals.length === 0 ? (
              <EmptyState title="No hospitals found" description="There are no hospitals matching the current filters." />
            ) : (
              <div className="platform-table-wrap">
                <table className="platform-table">
                  <thead>
                    <tr>
                      <th>Hospital</th><th>Location</th><th>Registration</th>
                      <th>Date registered</th><th>Status</th><th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHospitals.map((hospital) => (
                      <tr key={hospital.id}>
                        <td>
                          <div className="platform-hospital-cell">
                            <div className="platform-avatar">{getInitials(hospital.name)}</div>
                            <div>
                              <strong>{hospital.name}</strong>
                              <span>{hospital.email || "No email provided"}</span>
                            </div>
                          </div>
                        </td>
                        <td>{hospital.county || "Not provided"}</td>
                        <td>{hospital.registration_number || "Not provided"}</td>
                        <td>{formatDate(hospital.created_at)}</td>
                        <td><StatusBadge status={hospital.status} /></td>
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
                <p>People with platform-level access to Afya Smart.</p>
              </div>
              <button className="platform-button platform-button-primary" onClick={() => setShowAssignModal(true)}>
                + Assign administrator
              </button>
            </div>

            {loading ? <LoadingState /> : administrators.length === 0 ? (
              <EmptyState title="No administrators found" description="No platform administrator assignments were returned." />
            ) : (
              <div className="platform-admin-list">
                {administrators.map((administrator) => {
                  const profile = administrator.profile || {};
                  const profileId = administrator.profile_id;
                  return (
                    <article className="platform-admin-card" key={profileId}>
                      <div className="platform-admin-identity">
                        <div className="platform-avatar platform-avatar-large">{getInitials(profile.full_name)}</div>
                        <div>
                          <strong>{profile.full_name || "Unknown user"}</strong>
                          <span>{profile.phone || "No phone number"}</span>
                          <small>Profile ID: {profileId || "Unavailable"}</small>
                        </div>
                      </div>
                      <div className="platform-admin-meta">
                        <StatusBadge status={profile.account_status === "active" || profile.account_status === "verified" ? "active" : "suspended"} />
                        <span>Assigned {formatDate(administrator.created_at)}</span>
                      </div>
                      <button
                        className="platform-button platform-button-small platform-button-danger"
                        disabled={!profileId || actionId === profileId}
                        onClick={() => handleRemoveAdministrator(administrator)}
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

      {selectedHospital && <HospitalOverview hospital={selectedHospital} onClose={() => setSelectedHospital(null)} />}
      {showAssignModal && (
        <AssignAdministratorModal
          onClose={() => setShowAssignModal(false)}
          onAssigned={loadAdministrators}
        />
      )}
    </main>
  );
}
