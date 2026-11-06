import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  Clock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  UserCheck,
  Users,
  X
} from "lucide-react";
import { apiRequest } from "../../services/api";
import "./AdministrationModules.css";

const sections = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "applications", label: "Staff applications", icon: UserCheck },
  { id: "staff", label: "Staff profiles", icon: Users },
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "roles", label: "Roles and permissions", icon: Shield },
  { id: "accounts", label: "Account management", icon: Users },
  { id: "audit", label: "Audit logs", icon: ClipboardList }
];

const statusClass = (status) => {
  const value = String(status || "unknown").toLowerCase();

  if (["active", "approved", "completed", "paid"].includes(value)) {
    return "admin-status admin-status-success";
  }

  if (["pending", "under_review", "processing"].includes(value)) {
    return "admin-status admin-status-pending";
  }

  if (["rejected", "suspended", "inactive", "cancelled"].includes(value)) {
    return "admin-status admin-status-danger";
  }

  return "admin-status";
};

const getRows = (response) => {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.results)) return response.results;
  return [];
};

const getErrorMessage = (error) =>
  error?.message || "Something went wrong. Please try again.";

function AdminPageHeading({ title, description, action }) {
  return (
    <div className="admin-page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function AdminPanel({ title, description, children, action }) {
  return (
    <section className="admin-panel">
      <div className="admin-panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function AdminNotice({ message, type = "error", onClose }) {
  if (!message) return null;

  return (
    <div className={`admin-notice admin-notice-${type}`} role="status">
      <span>{message}</span>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Dismiss message">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

function AdminButton({
  children,
  onClick,
  type = "button",
  variant = "primary",
  disabled = false
}) {
  return (
    <button
      type={type}
      className={`admin-button admin-button-${variant}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}

function AdminLoading({ label = "Loading information..." }) {
  return (
    <div className="admin-loading">
      <RefreshCw size={18} className="admin-spin" />
      <span>{label}</span>
    </div>
  );
}

function AdminEmpty({ message }) {
  return <div className="admin-empty">{message}</div>;
}

function AdminTable({ columns, rows, emptyMessage = "No records found." }) {
  if (!rows.length) return <AdminEmpty message={emptyMessage} />;

  return (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key}>{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.id || row.application_id || row.profile_id || index}>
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

function useAdminResource(path) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(path);
      setRows(getRows(response));
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { rows, setRows, loading, error, refresh };
}

function OverviewSection({ role }) {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const endpoint =
    role === "platform_admin"
      ? "/api/platform/overview"
      : "/api/administration/overview";

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(endpoint);
      setSummary(response?.data || response || {});
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, [endpoint]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const metrics = [
    {
      label: "Staff members",
      value: summary?.staff_count ?? summary?.total_staff ?? "—"
    },
    {
      label: "Pending applications",
      value:
        summary?.pending_applications ??
        summary?.pending_staff_applications ??
        "—"
    },
    {
      label: "Departments",
      value: summary?.department_count ?? "—"
    },
    {
      label: role === "platform_admin" ? "Hospitals" : "Active accounts",
      value:
        role === "platform_admin"
          ? summary?.hospital_count ?? summary?.total_hospitals ?? "—"
          : summary?.active_accounts ?? "—"
    }
  ];

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Administration overview"
        description="Manage your organisation, staff access and operational structure."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh
          </AdminButton>
        }
      />

      <AdminNotice message={error} />

      {loading ? (
        <AdminLoading />
      ) : (
        <>
          <div className="admin-metric-grid">
            {metrics.map((metric) => (
              <div className="admin-metric-card" key={metric.label}>
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
              </div>
            ))}
          </div>

          <AdminPanel
            title="Administration workspace"
            description="Use the sections on the left to manage the organisation."
          >
            <div className="admin-overview-note">
              <Shield size={22} />
              <div>
                <strong>Access is permission-controlled</strong>
                <p>
                  Staff access, approvals and account changes should be
                  performed only by authorised administrators. Clinical
                  records remain protected by hospital-level permissions.
                </p>
              </div>
            </div>
          </AdminPanel>
        </>
      )}
    </div>
  );
}

function StaffApplicationsSection() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/staff-applications");

  const [processingId, setProcessingId] = useState("");
  const [actionError, setActionError] = useState("");
  const [notes, setNotes] = useState({});

  const updateApplication = async (application, decision) => {
    const id = application.id || application.application_id;

    if (!id) {
      setActionError("This application does not have a usable ID.");
      return;
    }

    setProcessingId(id);
    setActionError("");

    try {
      await apiRequest(
        `/api/staff-applications/${id}/${decision}`,
        {
          method: "POST",
          body: JSON.stringify({
            review_notes: notes[id] || ""
          })
        }
      );

      await refresh();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setProcessingId("");
    }
  };

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Staff applications"
        description="Review professional staff applications before granting hospital access."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh
          </AdminButton>
        }
      />

      <AdminNotice message={error || actionError} />

      <AdminPanel
        title="Applications awaiting review"
        description="Approval should follow identity and professional credential verification."
      >
        {loading ? (
          <AdminLoading />
        ) : (
          <AdminTable
            rows={rows}
            emptyMessage="There are no staff applications to review."
            columns={[
              {
                key: "applicant",
                label: "Applicant",
                render: (row) =>
                  row.full_name ||
                  row.profile?.full_name ||
                  row.applicant_name ||
                  "—"
              },
              {
                key: "role",
                label: "Requested role",
                render: (row) =>
                  row.role?.name ||
                  row.requested_role ||
                  row.role_name ||
                  "—"
              },
              {
                key: "department",
                label: "Department",
                render: (row) =>
                  row.department?.name || row.department_name || "—"
              },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <span className={statusClass(row.status || row.application_status)}>
                    {row.status || row.application_status || "Pending"}
                  </span>
                )
              },
              {
                key: "review",
                label: "Review",
                render: (row) => {
                  const id = row.id || row.application_id;
                  const status = String(
                    row.status || row.application_status || ""
                  ).toLowerCase();

                  if (["approved", "rejected"].includes(status)) {
                    return "Reviewed";
                  }

                  return (
                    <div className="admin-review-actions">
                      <input
                        value={notes[id] || ""}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [id]: event.target.value
                          }))
                        }
                        placeholder="Review note"
                        aria-label="Review note"
                      />
                      <div>
                        <AdminButton
                          disabled={processingId === id}
                          onClick={() => updateApplication(row, "approve")}
                        >
                          <Check size={14} />
                          Approve
                        </AdminButton>
                        <AdminButton
                          variant="danger"
                          disabled={processingId === id}
                          onClick={() => updateApplication(row, "reject")}
                        >
                          <X size={14} />
                          Reject
                        </AdminButton>
                      </div>
                    </div>
                  );
                }
              }
            ]}
          />
        )}
      </AdminPanel>
    </div>
  );
}

function StaffProfilesSection() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/staff");

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Staff profiles"
        description="View staff members associated with your hospital."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh
          </AdminButton>
        }
      />

      <AdminNotice message={error} />

      <AdminPanel title="Hospital staff">
        {loading ? (
          <AdminLoading />
        ) : (
          <AdminTable
            rows={rows}
            columns={[
              {
                key: "name",
                label: "Staff member",
                render: (row) =>
                  row.full_name ||
                  row.profile?.full_name ||
                  row.name ||
                  "—"
              },
              {
                key: "role",
                label: "Role",
                render: (row) =>
                  row.role?.name ||
                  row.role_name ||
                  row.role_code ||
                  "—"
              },
              {
                key: "department",
                label: "Department",
                render: (row) =>
                  row.department?.name || row.department_name || "—"
              },
              {
                key: "staff_number",
                label: "Staff number"
              },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <span className={statusClass(row.membership_status || row.status)}>
                    {row.membership_status || row.status || "—"}
                  </span>
                )
              }
            ]}
          />
        )}
      </AdminPanel>
    </div>
  );
}

function DepartmentsSection() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/departments");

  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({
    name: "",
    code: "",
    description: ""
  });

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFormError("");

    try {
      await apiRequest("/api/departments", {
        method: "POST",
        body: JSON.stringify(form)
      });

      setForm({ name: "", code: "", description: "" });
      setFormOpen(false);
      await refresh();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Departments"
        description="Create and maintain the departments within your hospital."
        action={
          <AdminButton onClick={() => setFormOpen((open) => !open)}>
            <Plus size={16} />
            Add department
          </AdminButton>
        }
      />

      <AdminNotice message={error || formError} />

      {formOpen && (
        <AdminPanel title="New department">
          <form className="admin-form" onSubmit={submit}>
            <div className="admin-form-grid">
              <label>
                Department name
                <input
                  required
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="e.g. Outpatient"
                />
              </label>
              <label>
                Department code
                <input
                  value={form.code}
                  onChange={(event) =>
                    setForm({ ...form, code: event.target.value })
                  }
                  placeholder="e.g. OPD"
                />
              </label>
              <label className="admin-field-full">
                Description
                <textarea
                  rows="3"
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Department responsibilities"
                />
              </label>
            </div>
            <div className="admin-form-actions">
              <AdminButton type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save department"}
              </AdminButton>
              <AdminButton
                variant="secondary"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </AdminButton>
            </div>
          </form>
        </AdminPanel>
      )}

      <AdminPanel title="Hospital departments">
        {loading ? (
          <AdminLoading />
        ) : (
          <AdminTable
            rows={rows}
            columns={[
              { key: "name", label: "Department" },
              { key: "code", label: "Code" },
              { key: "description", label: "Description" },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <span className={statusClass(row.status || (row.is_active ? "active" : "inactive"))}>
                    {row.status || (row.is_active ? "Active" : "Inactive")}
                  </span>
                )
              }
            ]}
          />
        )}
      </AdminPanel>
    </div>
  );
}

function RolesSection() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/roles");

  const [selectedRole, setSelectedRole] = useState("");
  const [permissions, setPermissions] = useState([]);
  const [loadingPermissions, setLoadingPermissions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [permissionError, setPermissionError] = useState("");

  const loadPermissions = async (roleId) => {
    if (!roleId) {
      setPermissions([]);
      return;
    }

    setLoadingPermissions(true);
    setPermissionError("");

    try {
      const response = await apiRequest(`/api/roles/${roleId}/permissions`);
      setPermissions(getRows(response));
    } catch (requestError) {
      setPermissionError(getErrorMessage(requestError));
    } finally {
      setLoadingPermissions(false);
    }
  };

  const changeRole = (roleId) => {
    setSelectedRole(roleId);
    loadPermissions(roleId);
  };

  const togglePermission = (permissionId) => {
    setPermissions((current) =>
      current.map((permission) =>
        permission.id === permissionId
          ? { ...permission, enabled: !permission.enabled }
          : permission
      )
    );
  };

  const savePermissions = async () => {
    if (!selectedRole) return;

    setSaving(true);
    setPermissionError("");

    try {
      await apiRequest(`/api/roles/${selectedRole}/permissions`, {
        method: "PUT",
        body: JSON.stringify({
          permissions: permissions
            .filter((permission) => permission.enabled)
            .map((permission) => permission.id)
        })
      });
    } catch (requestError) {
      setPermissionError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Roles and permissions"
        description="Control which actions each hospital role is authorised to perform."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh roles
          </AdminButton>
        }
      />

      <AdminNotice message={error || permissionError} />

      <AdminPanel
        title="Select a role"
        description="Permission changes should follow your hospital's access policy."
      >
        {loading ? (
          <AdminLoading />
        ) : (
          <label className="admin-select-field">
            Role
            <select
              value={selectedRole}
              onChange={(event) => changeRole(event.target.value)}
            >
              <option value="">Select a role</option>
              {rows.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name || role.code || role.id}
                </option>
              ))}
            </select>
          </label>
        )}
      </AdminPanel>

      {selectedRole && (
        <AdminPanel
          title="Permission assignments"
          description="Only enable permissions required for the selected role."
          action={
            <AdminButton onClick={savePermissions} disabled={saving}>
              {saving ? "Saving..." : "Save permissions"}
            </AdminButton>
          }
        >
          {loadingPermissions ? (
            <AdminLoading label="Loading permissions..." />
          ) : permissions.length ? (
            <div className="admin-permission-list">
              {permissions.map((permission) => (
                <label
                  className="admin-permission-item"
                  key={permission.id}
                >
                  <span>
                    <strong>
                      {permission.name || permission.code || permission.id}
                    </strong>
                    <small>
                      {permission.description || permission.code || ""}
                    </small>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(
                      permission.enabled ??
                      permission.assigned ??
                      permission.has_permission
                    )}
                    onChange={() => togglePermission(permission.id)}
                  />
                </label>
              ))}
            </div>
          ) : (
            <AdminEmpty message="No permissions were returned for this role." />
          )}
        </AdminPanel>
      )}
    </div>
  );
}

function AccountsSection() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/administration/accounts");

  const [processingId, setProcessingId] = useState("");
  const [actionError, setActionError] = useState("");

  const updateStatus = async (account, status) => {
    const id = account.profile_id || account.id || account.user_id;
    if (!id) return;

    setProcessingId(id);
    setActionError("");

    try {
      await apiRequest(`/api/profiles/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ account_status: status })
      });

      await refresh();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setProcessingId("");
    }
  };

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Account management"
        description="Manage account status while preserving records and audit history."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh
          </AdminButton>
        }
      />

      <AdminNotice message={error || actionError} />

      <AdminPanel
        title="User accounts"
        description="Deactivation and suspension should not delete clinical or financial history."
      >
        {loading ? (
          <AdminLoading />
        ) : (
          <AdminTable
            rows={rows}
            columns={[
              {
                key: "name",
                label: "Account holder",
                render: (row) =>
                  row.full_name || row.profile?.full_name || row.name || "—"
              },
              { key: "email", label: "Email" },
              {
                key: "role",
                label: "Role",
                render: (row) =>
                  row.role?.name || row.role_code || row.role || "—"
              },
              {
                key: "status",
                label: "Account status",
                render: (row) => (
                  <span className={statusClass(row.account_status || row.status)}>
                    {row.account_status || row.status || "—"}
                  </span>
                )
              },
              {
                key: "actions",
                label: "Actions",
                render: (row) => {
                  const id = row.profile_id || row.id || row.user_id;
                  const currentStatus = String(
                    row.account_status || row.status || ""
                  ).toLowerCase();

                  return (
                    <select
                      value={currentStatus}
                      disabled={processingId === id}
                      onChange={(event) =>
                        updateStatus(row, event.target.value)
                      }
                      aria-label={`Change account status for ${row.full_name || row.name || "user"}`}
                    >
                      <option value={currentStatus}>
                        {currentStatus || "Select status"}
                      </option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                      <option value="inactive">Inactive</option>
                      <option value="archived">Archived</option>
                    </select>
                  );
                }
              }
            ]}
          />
        )}
      </AdminPanel>
    </div>
  );
}

function AuditSection() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/audit-logs");

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Audit logs"
        description="Review recorded administrative and security-related actions."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh
          </AdminButton>
        }
      />

      <AdminNotice message={error} />

      <AdminPanel
        title="Activity history"
        description="Audit records should be append-only and visible only to authorised users."
      >
        {loading ? (
          <AdminLoading />
        ) : (
          <AdminTable
            rows={rows}
            columns={[
              {
                key: "created_at",
                label: "Date and time",
                render: (row) =>
                  row.created_at
                    ? new Date(row.created_at).toLocaleString()
                    : "—"
              },
              {
                key: "actor",
                label: "User",
                render: (row) =>
                  row.actor?.full_name ||
                  row.actor_name ||
                  row.actor_id ||
                  "System"
              },
              {
                key: "action",
                label: "Action",
                render: (row) => row.action || row.event_type || "—"
              },
              {
                key: "resource",
                label: "Affected resource",
                render: (row) =>
                  row.resource_type
                    ? `${row.resource_type} ${row.resource_id || ""}`
                    : row.entity || "—"
              },
              {
                key: "ip_address",
                label: "IP address"
              }
            ]}
          />
        )}
      </AdminPanel>
    </div>
  );
}

function HospitalRegistrationForm({ onCreated, onCancel }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    registration_number: "",
    email: "",
    phone: "",
    address: "",
    county: "",
    country: "Kenya"
  });

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      await apiRequest("/api/hospitals", {
        method: "POST",
        body: JSON.stringify(form)
      });

      onCreated();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPanel title="Register a hospital">
      <AdminNotice message={error} />
      <form className="admin-form" onSubmit={submit}>
        <div className="admin-form-grid">
          <label>
            Hospital name
            <input
              required
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
            />
          </label>
          <label>
            Registration number
            <input
              required
              value={form.registration_number}
              onChange={(event) =>
                update("registration_number", event.target.value)
              }
            />
          </label>
          <label>
            Official email
            <input
              type="email"
              required
              value={form.email}
              onChange={(event) => update("email", event.target.value)}
            />
          </label>
          <label>
            Phone number
            <input
              required
              value={form.phone}
              onChange={(event) => update("phone", event.target.value)}
            />
          </label>
          <label className="admin-field-full">
            Physical address
            <input
              required
              value={form.address}
              onChange={(event) => update("address", event.target.value)}
            />
          </label>
          <label>
            County
            <input
              required
              value={form.county}
              onChange={(event) => update("county", event.target.value)}
            />
          </label>
          <label>
            Country
            <input
              required
              value={form.country}
              onChange={(event) => update("country", event.target.value)}
            />
          </label>
        </div>
        <div className="admin-form-actions">
          <AdminButton type="submit" disabled={saving}>
            {saving ? "Registering..." : "Register hospital"}
          </AdminButton>
          <AdminButton variant="secondary" onClick={onCancel}>
            Cancel
          </AdminButton>
        </div>
      </form>
    </AdminPanel>
  );
}

export function HospitalManagementModule() {
  const { rows, loading, error, refresh } =
    useAdminResource("/api/platform/hospitals");

  const [showRegistration, setShowRegistration] = useState(false);
  const [search, setSearch] = useState("");
  const [processingId, setProcessingId] = useState("");
  const [actionError, setActionError] = useState("");

  const updateHospitalStatus = async (hospital, status) => {
    const id = hospital.id || hospital.hospital_id;
    if (!id) return;

    setProcessingId(id);
    setActionError("");

    try {
      await apiRequest(`/api/platform/hospitals/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });

      await refresh();
    } catch (requestError) {
      setActionError(getErrorMessage(requestError));
    } finally {
      setProcessingId("");
    }
  };

  const filteredRows = rows.filter((hospital) => {
    const value = [
      hospital.name,
      hospital.registration_number,
      hospital.county,
      hospital.email
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return value.includes(search.toLowerCase());
  });

  return (
    <div className="admin-section-content">
      <AdminPageHeading
        title="Hospital management"
        description="Register hospitals and manage their platform-level onboarding status."
        action={
          <AdminButton
            onClick={() => setShowRegistration((current) => !current)}
          >
            <Plus size={16} />
            Register hospital
          </AdminButton>
        }
      />

      <AdminNotice message={error || actionError} />

      {showRegistration && (
        <HospitalRegistrationForm
          onCreated={async () => {
            setShowRegistration(false);
            await refresh();
          }}
          onCancel={() => setShowRegistration(false)}
        />
      )}

      <AdminPanel
        title="Registered hospitals"
        description="Platform-level hospital administration. This screen does not grant access to hospital clinical records."
        action={
          <AdminButton onClick={refresh} variant="secondary">
            <RefreshCw size={15} />
            Refresh
          </AdminButton>
        }
      >
        <div className="admin-search">
          <Search size={17} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search hospitals by name, county or registration number"
          />
        </div>

        {loading ? (
          <AdminLoading />
        ) : (
          <AdminTable
            rows={filteredRows}
            emptyMessage="No hospitals match this search."
            columns={[
              { key: "name", label: "Hospital" },
              {
                key: "registration_number",
                label: "Registration number"
              },
              { key: "county", label: "County" },
              { key: "email", label: "Official email" },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <span className={statusClass(row.status)}>
                    {row.status || "—"}
                  </span>
                )
              },
              {
                key: "actions",
                label: "Platform status",
                render: (row) => {
                  const id = row.id || row.hospital_id;
                  const currentStatus = String(row.status || "").toLowerCase();

                  return (
                    <select
                      value={currentStatus}
                      disabled={processingId === id}
                      onChange={(event) =>
                        updateHospitalStatus(row, event.target.value)
                      }
                      aria-label={`Change status for ${row.name || "hospital"}`}
                    >
                      <option value={currentStatus}>
                        {currentStatus || "Select status"}
                      </option>
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="suspended">Suspended</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  );
                }
              }
            ]}
          />
        )}
      </AdminPanel>
    </div>
  );
}

export default function AdministrationModule() {
  const [activeSection, setActiveSection] = useState("overview");

  const content = {
    overview: <OverviewSection role="hospital_admin" />,
    applications: <StaffApplicationsSection />,
    staff: <StaffProfilesSection />,
    departments: <DepartmentsSection />,
    roles: <RolesSection />,
    accounts: <AccountsSection />,
    audit: <AuditSection />
  };

  return (
    <div className="admin-layout">
      <aside className="admin-section-sidebar">
        <div className="admin-section-sidebar-heading">
          <span>MANAGEMENT</span>
          <strong>Hospital administration</strong>
        </div>

        <nav>
          {sections.map((section) => {
            const Icon = section.icon;

            return (
              <button
                type="button"
                key={section.id}
                className={
                  activeSection === section.id ? "active" : ""
                }
                onClick={() => setActiveSection(section.id)}
              >
                <Icon size={17} />
                <span>{section.label}</span>
                <ChevronDown size={14} className="admin-nav-chevron" />
              </button>
            );
          })}
        </nav>
      </aside>

      <div className="admin-section-main">
        {content[activeSection] || content.overview}
      </div>
    </div>
  );
}
