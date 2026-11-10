
import "./AdministrationModules.css";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Building2,
  ClipboardList,
  Plus,
  RefreshCw,
  ShieldCheck,
  Users
} from "lucide-react";
import { apiRequest } from "../../services/api";
import { useAuth } from "../../context/AuthContext";

const roleOptions = [
  "doctor",
  "nurse",
  "receptionist",
  "pharmacist",
  "lab_technician",
  "hospital_admin"
];

const tabs = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "directory", label: "Staff directory", icon: Users },
  { id: "staff", label: "Staff applications", icon: Users },
  { id: "departments", label: "Departments", icon: Building2 },
  { id: "roles", label: "Roles & permissions", icon: ShieldCheck },
  { id: "audit", label: "Audit logs", icon: ClipboardList }
];

function Panel({
  title,
  description,
  children,
  action,
  onAction
}) {
  const actionContent = action || (
    onAction ? (
      <button
        className="secondary-button"
        onClick={onAction}
        type="button"
      >
        <RefreshCw size={15} />
        Refresh
      </button>
    ) : null
  );

  return (
    <section className="module-panel">
      <div className="module-panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>

        {actionContent}
      </div>

      {children}
    </section>
  );
}

function StatusLabel({ value }) {
  const status = String(value || "unknown").toLowerCase();

  return (
    <span className={`status-label status-${status.replaceAll("_", "-")}`}>
      {status.replaceAll("_", " ")}
    </span>
  );
}

function DataTable({
  columns,
  rows,
  emptyMessage = "No records found."
}) {
  if (!rows.length) {
    return (
      <div className="module-empty-state">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="module-table-wrap">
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
          {rows.map((row, index) => (
            <tr
              key={
                row.id ||
                row.application_id ||
                row.hospital_id ||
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
          ))}
        </tbody>
      </table>
    </div>
  );
}

function extractRecords(response) {
  const payload = response?.data ?? response;

  if (Array.isArray(payload)) {
    return payload;
  }

  const records =
    payload?.items ||
    payload?.results ||
    payload?.applications ||
    payload?.hospitals ||
    payload?.departments ||
    payload?.staff ||
    payload?.logs ||
    payload?.invoices ||
    payload?.requests ||
    payload?.prescriptions ||
    payload?.medicines ||
    [];

  return Array.isArray(records) ? records : [];
}

function useAdminResource(path) {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiRequest(path);
      const payload = response?.data ?? response;

      setItems(extractRecords(response));

      setMeta({
        availablePermissions:
          response?.available_permissions ||
          payload?.available_permissions ||
          []
      });
    } catch (err) {
      setError(err.message || "Unable to load records.");
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    items,
    setItems,
    meta,
    loading,
    error,
    refresh
  };
}

function OverviewTab() {
  const {
    items: applications,
    loading: applicationsLoading
  } = useAdminResource("/api/admin/staff-applications");

  const {
    items: departments,
    loading: departmentsLoading
  } = useAdminResource("/api/admin/departments");

  const {
    items: staff,
    loading: staffLoading
  } = useAdminResource("/api/admin/staff");

  const {
    items: laboratory,
    loading: laboratoryLoading
  } = useAdminResource("/api/laboratory/requests");

  const {
    items: prescriptions,
    loading: prescriptionsLoading
  } = useAdminResource("/api/prescriptions");

  const {
    items: medicines,
    loading: medicinesLoading
  } = useAdminResource("/api/pharmacy/medicines");

  const {
    items: invoices,
    loading: invoicesLoading
  } = useAdminResource("/api/billing/invoices");

  const pending = applications.filter(
    (item) => item.status === "pending"
  ).length;

  const stats = [
    {
      label: "Staff members",
      value: staffLoading ? "…" : staff.length
    },
    {
      label: "Pending applications",
      value: applicationsLoading ? "…" : pending
    },
    {
      label: "Departments",
      value: departmentsLoading ? "…" : departments.length
    },
    {
      label: "Laboratory requests",
      value: laboratoryLoading ? "…" : laboratory.length
    },
    {
      label: "Prescriptions",
      value: prescriptionsLoading ? "…" : prescriptions.length
    },
    {
      label: "Active medicines",
      value: medicinesLoading ? "…" : medicines.length
    },
    {
      label: "Hospital invoices",
      value: invoicesLoading ? "…" : invoices.length
    }
  ];

  return (
    <div className="module-content-stack">
      <div className="module-stats-grid">
        {stats.map((stat) => (
          <div className="module-stat-card" key={stat.label}>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
          </div>
        ))}
      </div>

      <Panel
        title="Hospital administration"
        description="Manage your hospital's workforce, departments and access policies."
      >
        <p>
          Use the sections above to review staff applications, maintain
          departments, inspect laboratory requests, prescriptions, pharmacy
          stock, hospital billing and audit activity. All records are scoped
          to the selected hospital.
        </p>
      </Panel>
    </div>
  );
}

function StaffDirectoryTab() {
  const { items, loading, error, refresh } =
    useAdminResource("/api/admin/staff");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const normalizedSearch = search.trim().toLowerCase();

  const filteredStaff = items.filter((member) => {
    const name = member.profile?.full_name || member.full_name || "";
    const phone = member.profile?.phone || member.phone || "";

    const role =
      member.role?.code ||
      member.role?.name ||
      member.role_code ||
      "";

    const membershipId = member.id || "";

    const matchesSearch =
      !normalizedSearch ||
      [name, phone, role, membershipId].some((value) =>
        String(value).toLowerCase().includes(normalizedSearch)
      );

    const matchesRole =
      roleFilter === "all" ||
      String(
        member.role?.code || member.role_code || ""
      ).toLowerCase() === roleFilter;

    const status = String(
      member.membership_status || member.status || "unknown"
    ).toLowerCase();

    const matchesStatus =
      statusFilter === "all" || status === statusFilter;

    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = items.filter(
    (member) =>
      String(
        member.membership_status || member.status || ""
      ).toLowerCase() === "active"
  ).length;

  const pendingCount = items.filter(
    (member) =>
      String(
        member.membership_status || member.status || ""
      ).toLowerCase() === "pending"
  ).length;

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? "—"
      : date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric"
        });
  };

  const roleLabel = (member) => {
    const role =
      member.role?.name ||
      member.role?.code ||
      member.role_code;

    if (!role) return "—";

    return String(role)
      .replaceAll("_", " ")
      .replace(/\b\w/g, (character) => character.toUpperCase());
  };

  return (
    <div className="module-content-stack">
      <div className="module-stats-grid">
        <div className="module-stat-card">
          <span>Total staff memberships</span>
          <strong>{loading ? "…" : items.length}</strong>
        </div>

        <div className="module-stat-card">
          <span>Active memberships</span>
          <strong>{loading ? "…" : activeCount}</strong>
        </div>

        <div className="module-stat-card">
          <span>Pending memberships</span>
          <strong>{loading ? "…" : pendingCount}</strong>
        </div>
      </div>

      <Panel
        title="Staff directory"
        description="View staff members linked to this hospital. Staff applications remain separate and are reviewed in the Staff applications tab."
        action={
          <button
            className="secondary-button"
            onClick={refresh}
            type="button"
          >
            <RefreshCw size={15} />
            Refresh
          </button>
        }
      >
        <div className="module-form-grid">
          <label>
            Search staff
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, phone, role or membership ID"
            />
          </label>

          <label>
            Filter by role
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
            >
              <option value="all">All roles</option>

              {roleOptions.map((role) => (
                <option key={role} value={role}>
                  {role
                    .replaceAll("_", " ")
                    .replace(/\b\w/g, (character) =>
                      character.toUpperCase()
                    )}
                </option>
              ))}
            </select>
          </label>

          <label>
            Filter by membership status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        </div>

        {error && (
          <p className="module-error">{error}</p>
        )}

        {loading ? (
          <p>Loading hospital staff...</p>
        ) : (
          <DataTable
            rows={filteredStaff}
            emptyMessage={
              items.length
                ? "No staff members match the current search and filters."
                : "No staff memberships were found for this hospital."
            }
            columns={[
              {
                key: "name",
                label: "Staff member",
                render: (member) =>
                  member.profile?.full_name ||
                  member.full_name ||
                  "Name unavailable"
              },
              {
                key: "role",
                label: "Role",
                render: (member) => roleLabel(member)
              },
              {
                key: "phone",
                label: "Phone",
                render: (member) =>
                  member.profile?.phone ||
                  member.phone ||
                  "—"
              },
              {
                key: "email",
                label: "Email",
                render: (member) =>
                  member.profile?.email ||
                  member.email ||
                  "—"
              },
              {
                key: "membership_status",
                label: "Membership status",
                render: (member) => (
                  <StatusLabel
                    value={
                      member.membership_status ||
                      member.status
                    }
                  />
                )
              },
              {
                key: "created_at",
                label: "Joined",
                render: (member) =>
                  formatDate(member.created_at)
              },
              {
                key: "id",
                label: "Membership ID",
                render: (member) => member.id || "—"
              }
            ]}
          />
        )}

        <p className="module-help">
          Email and department details are shown only when the staff endpoint
          supplies them. The current staff response provides the member's
          profile name and phone, role, membership status and join date.
        </p>
      </Panel>
    </div>
  );
}

function StaffApplicationsTab() {
  const { items, loading, error, refresh } =
    useAdminResource("/api/admin/staff-applications");

  const [processing, setProcessing] = useState("");
  const [message, setMessage] = useState("");

  const reviewApplication = async (applicationId, decision) => {
    setProcessing(applicationId);
    setMessage("");

    try {
      await apiRequest(
        `/api/admin/staff-applications/${applicationId}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({ decision })
        }
      );

      setMessage(`Application ${decision}.`);
      await refresh();
    } catch (err) {
      setMessage(err.message || "Unable to update application.");
    } finally {
      setProcessing("");
    }
  };

  return (
    <Panel
      title="Staff applications"
      description="Approve or reject requests to join this hospital."
      action={
        <button
          className="secondary-button"
          onClick={refresh}
          type="button"
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      }
    >
      {message && (
        <p className="module-feedback">{message}</p>
      )}

      {error && (
        <p className="module-error">{error}</p>
      )}

      {loading ? (
        <p>Loading applications...</p>
      ) : (
        <DataTable
          rows={items}
          emptyMessage="There are no staff applications to review."
          columns={[
            {
              key: "applicant",
              label: "Applicant",
              render: (row) =>
                row.profile?.full_name ||
                row.full_name ||
                row.applicant_name ||
                "—"
            },
            {
              key: "email",
              label: "Email",
              render: (row) =>
                row.profile?.email ||
                row.email ||
                "—"
            },
            {
              key: "requested_role",
              label: "Requested role"
            },
            {
              key: "status",
              label: "Status",
              render: (row) => (
                <StatusLabel value={row.status} />
              )
            },
            {
              key: "actions",
              label: "Review",
              render: (row) => (
                <div className="table-actions">
                  <button
                    className="small-button"
                    type="button"
                    disabled={
                      processing === row.id ||
                      row.status !== "pending"
                    }
                    onClick={() =>
                      reviewApplication(row.id, "approved")
                    }
                  >
                    {processing === row.id
                      ? "Saving..."
                      : "Approve"}
                  </button>

                  <button
                    className="small-button danger-text"
                    type="button"
                    disabled={
                      processing === row.id ||
                      row.status !== "pending"
                    }
                    onClick={() =>
                      reviewApplication(row.id, "rejected")
                    }
                  >
                    Reject
                  </button>
                </div>
              )
            }
          ]}
        />
      )}
    </Panel>
  );
}

function DepartmentsTab() {
  const { items, loading, error, refresh } =
    useAdminResource("/api/admin/departments");

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const createDepartment = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      await apiRequest("/api/admin/departments", {
        method: "POST",
        body: JSON.stringify({ name, description })
      });

      setName("");
      setDescription("");
      setMessage("Department created.");
      await refresh();
    } catch (err) {
      setMessage(err.message || "Unable to create department.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="module-content-stack">
      <Panel
        title="Add department"
        description="Create a department within your hospital."
      >
        <form
          className="module-form-grid"
          onSubmit={createDepartment}
        >
          <label>
            Department name
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Outpatient"
            />
          </label>

          <label>
            Description
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Department description"
            />
          </label>

          <button
            className="primary-button"
            disabled={saving}
            type="submit"
          >
            <Plus size={16} />
            {saving ? "Creating..." : "Add department"}
          </button>
        </form>

        {message && (
          <p className="module-feedback">{message}</p>
        )}
      </Panel>

      <Panel
        title="Hospital departments"
        onAction={refresh}
      >
        {error && (
          <p className="module-error">{error}</p>
        )}

        {loading ? (
          <p>Loading departments...</p>
        ) : (
          <DataTable
            rows={items}
            columns={[
              { key: "name", label: "Department" },
              { key: "description", label: "Description" },
              {
                key: "status",
                label: "Status",
                render: (row) => (
                  <StatusLabel value={row.status || "active"} />
                )
              }
            ]}
          />
        )}
      </Panel>
    </div>
  );
}

function RolesTab() {
  const { items, meta, loading, error, refresh } =
    useAdminResource("/api/admin/roles");

  const [selectedRole, setSelectedRole] = useState("");
  const [permissions, setPermissions] = useState([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const availablePermissions =
    meta.availablePermissions || [];

  const hospitalRoles = items.filter(
    (item) => item.scope === "hospital"
  );

  const selectedRoleRecord = hospitalRoles.find(
    (item) => item.code === selectedRole
  );

  useEffect(() => {
    setPermissions(
      selectedRoleRecord?.permissions || []
    );
  }, [selectedRoleRecord]);

  const savePermissions = async () => {
    if (!selectedRole) return;

    setSaving(true);
    setMessage("");

    try {
      await apiRequest(
        `/api/admin/roles/${encodeURIComponent(selectedRole)}/permissions`,
        {
          method: "PUT",
          body: JSON.stringify({ permissions })
        }
      );

      setMessage(
        "Hospital-specific role permissions saved."
      );

      await refresh();
    } catch (err) {
      setMessage(
        err.message || "Unable to update permissions."
      );
    } finally {
      setSaving(false);
    }
  };

  const togglePermission = (permissionCode) => {
    setPermissions((current) =>
      current.includes(permissionCode)
        ? current.filter((item) => item !== permissionCode)
        : [...current, permissionCode]
    );
  };

  const protectedAdminPermissions = new Set([
    "hospitals.view",
    "staff.manage",
    "memberships.manage",
    "audit_logs.view",
    "payments.view"
  ]);

  return (
    <div className="module-content-stack">
      <Panel
        title="Hospital role templates"
        description="Review the role templates available to this hospital."
        onAction={refresh}
      >
        {error && (
          <p className="module-error">{error}</p>
        )}

        {loading ? (
          <p>Loading roles...</p>
        ) : (
          <DataTable
            rows={items}
            columns={[
              { key: "name", label: "Role" },
              { key: "code", label: "Role code" },
              {
                key: "scope",
                label: "Scope",
                render: (row) => row.scope || "hospital"
              },
              {
                key: "has_hospital_override",
                label: "Configuration",
                render: (row) =>
                  row.has_hospital_override
                    ? "Customized for this hospital"
                    : "Using platform defaults"
              }
            ]}
          />
        )}
      </Panel>

      <Panel
        title="Hospital-specific permissions"
        description="Changes apply only to this hospital. The platform's global role templates are not modified."
      >
        <label className="module-field">
          Select role

          <select
            value={selectedRole}
            onChange={(event) => {
              setSelectedRole(event.target.value);
              setMessage("");
            }}
          >
            <option value="">
              Choose a hospital role
            </option>

            {hospitalRoles.map((item) => (
              <option key={item.id} value={item.code}>
                {item.name || item.code}
              </option>
            ))}
          </select>
        </label>

        {selectedRoleRecord && (
          <>
            <p className="module-help">
              {selectedRoleRecord.has_hospital_override
                ? "This role has a hospital-specific permission configuration."
                : "This role currently inherits the platform's default permissions. Saving creates a hospital-specific override."}
            </p>

            <div className="module-permission-list">
              {availablePermissions.map((permission) => {
                const protectedPermission =
                  selectedRole === "hospital_admin" &&
                  protectedAdminPermissions.has(
                    permission.code
                  );

                return (
                  <label
                    className="module-check-row"
                    key={permission.code}
                  >
                    <input
                      type="checkbox"
                      checked={permissions.includes(
                        permission.code
                      )}
                      disabled={protectedPermission}
                      onChange={() =>
                        togglePermission(permission.code)
                      }
                    />

                    <span>
                      <strong>
                        {permission.name || permission.code}
                      </strong>

                      <small>{permission.code}</small>

                      {permission.description && (
                        <small>
                          {permission.description}
                        </small>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>

            <button
              className="primary-button"
              type="button"
              disabled={!selectedRole || saving}
              onClick={savePermissions}
            >
              {saving
                ? "Saving..."
                : "Save hospital permissions"}
            </button>
          </>
        )}

        {message && (
          <p className="module-feedback">{message}</p>
        )}
      </Panel>
    </div>
  );
}

function AuditTab() {
  const { items, loading, error, refresh } =
    useAdminResource("/api/admin/audit-logs");

  return (
    <Panel
      title="Hospital audit logs"
      description="Review recorded actions performed within this hospital."
      onAction={refresh}
    >
      {error && (
        <p className="module-error">{error}</p>
      )}

      {loading ? (
        <p>Loading audit logs...</p>
      ) : (
        <DataTable
          rows={items}
          columns={[
            { key: "created_at", label: "Date" },
            { key: "actor_name", label: "User" },
            { key: "action", label: "Action" },
            { key: "resource_type", label: "Resource" },
            { key: "resource_id", label: "Resource ID" }
          ]}
        />
      )}
    </Panel>
  );
}

export function HospitalAdministrationModule() {
  const { role } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");

  if (role !== "hospital_admin") {
    return (
      <section className="module-page">
        <h1>Access restricted</h1>
        <p>
          This workspace is only available to hospital administrators.
        </p>
      </section>
    );
  }

  const content = {
    overview: <OverviewTab />,
    directory: <StaffDirectoryTab />,
    staff: <StaffApplicationsTab />,
    departments: <DepartmentsTab />,
    roles: <RolesTab />,
    audit: <AuditTab />
  };

  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Hospital administration</h1>
          <p>Manage hospital operations, workforce and access.</p>
        </div>
      </div>

      <div className="module-tabs">
        {tabs.map((tab) => {
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              className={
                `module-tab ${activeTab === tab.id ? "active" : ""}`
              }
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {content[activeTab]}
    </section>
  );
}

export function PlatformAdministrationModule() {
  const { role } = useAuth();

  const { items, loading, error, refresh } =
    useAdminResource("/api/platform/hospitals");

  const [form, setForm] = useState({
    name: "",
    registration_number: "",
    email: "",
    phone: "",
    county: "",
    address: ""
  });

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [updatingHospital, setUpdatingHospital] = useState("");

  if (role !== "platform_admin") {
    return (
      <section className="module-page">
        <h1>Access restricted</h1>
        <p>
          This workspace is only available to platform administrators.
        </p>
      </section>
    );
  }

  const updateField = (event) => {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  };

  const registerHospital = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");

    try {
      await apiRequest("/api/platform/hospitals", {
        method: "POST",
        body: JSON.stringify(form)
      });

      setForm({
        name: "",
        registration_number: "",
        email: "",
        phone: "",
        county: "",
        address: ""
      });

      setMessage("Hospital registration submitted.");
      await refresh();
    } catch (err) {
      setMessage(
        err.message || "Unable to register hospital."
      );
    } finally {
      setSaving(false);
    }
  };

  const changeHospitalStatus = async (
    hospitalId,
    status
  ) => {
    setUpdatingHospital(hospitalId);
    setMessage("");

    try {
      await apiRequest(
        `/api/platform/hospitals/${hospitalId}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status })
        }
      );

      setMessage(
        `Hospital status changed to ${status}.`
      );

      await refresh();
    } catch (err) {
      setMessage(
        err.message || "Unable to update hospital status."
      );
    } finally {
      setUpdatingHospital("");
    }
  };

  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Platform management</h1>
          <p>
            Register hospitals and manage platform-level operations.
          </p>
        </div>
      </div>

      <div className="module-stats-grid">
        <div className="module-stat-card">
          <span>Registered hospitals</span>
          <strong>{loading ? "…" : items.length}</strong>
        </div>

        <div className="module-stat-card">
          <span>Active hospitals</span>
          <strong>
            {loading
              ? "…"
              : items.filter(
                  (item) => item.status === "active"
                ).length}
          </strong>
        </div>

        <div className="module-stat-card">
          <span>Pending onboarding</span>
          <strong>
            {loading
              ? "…"
              : items.filter(
                  (item) => item.status === "pending"
                ).length}
          </strong>
        </div>
      </div>

      <div className="module-content-stack">
        <Panel
          title="Register a hospital"
          description="Create a hospital tenant and begin its onboarding process."
        >
          <form
            className="module-form-grid"
            onSubmit={registerHospital}
          >
            <label>
              Hospital name
              <input
                name="name"
                value={form.name}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Registration number
              <input
                name="registration_number"
                value={form.registration_number}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Official email
              <input
                name="email"
                type="email"
                value={form.email}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Phone
              <input
                name="phone"
                value={form.phone}
                onChange={updateField}
                required
              />
            </label>

            <label>
              County
              <input
                name="county"
                value={form.county}
                onChange={updateField}
                required
              />
            </label>

            <label>
              Physical address
              <input
                name="address"
                value={form.address}
                onChange={updateField}
                required
              />
            </label>

            <button
              className="primary-button"
              type="submit"
              disabled={saving}
            >
              <Plus size={16} />

              {saving
                ? "Submitting..."
                : "Register hospital"}
            </button>
          </form>

          {message && (
            <p className="module-feedback">{message}</p>
          )}
        </Panel>

        <Panel
          title="Registered hospitals"
          description="Manage hospital onboarding and platform status."
          action={
            <button
              className="secondary-button"
              onClick={refresh}
              type="button"
            >
              <RefreshCw size={15} />
              Refresh
            </button>
          }
        >
          {error && (
            <p className="module-error">{error}</p>
          )}

          {loading ? (
            <p>Loading hospitals...</p>
          ) : (
            <DataTable
              rows={items}
              columns={[
                { key: "name", label: "Hospital" },
                {
                  key: "registration_number",
                  label: "Registration no."
                },
                { key: "county", label: "County" },
                {
                  key: "status",
                  label: "Status",
                  render: (row) => (
                    <StatusLabel value={row.status} />
                  )
                },
                {
                  key: "actions",
                  label: "Platform action",
                  render: (row) => (
                    <div className="table-actions">
                      {row.status !== "active" && (
                        <button
                          className="small-button"
                          type="button"
                          disabled={updatingHospital === row.id}
                          onClick={() =>
                            changeHospitalStatus(
                              row.id,
                              "active"
                            )
                          }
                        >
                          {updatingHospital === row.id
                            ? "Updating..."
                            : "Activate"}
                        </button>
                      )}

                      {row.status === "active" && (
                        <button
                          className="small-button danger-text"
                          type="button"
                          disabled={updatingHospital === row.id}
                          onClick={() =>
                            changeHospitalStatus(
                              row.id,
                              "suspended"
                            )
                          }
                        >
                          {updatingHospital === row.id
                            ? "Updating..."
                            : "Suspend"}
                        </button>
                      )}
                    </div>
                  )
                }
              ]}
            />
          )}
        </Panel>
      </div>

      <Panel
        title="Platform access boundary"
        description="Platform administration is not clinical administration."
      >
        <p>
          This screen exposes hospital registration and platform status
          controls only. It does not provide access to patient records,
          prescriptions, laboratory results or other hospital clinical data.
          Those records must remain protected by hospital membership,
          permissions and database-level tenant isolation.
        </p>
      </Panel>
    </section>
  );
}
