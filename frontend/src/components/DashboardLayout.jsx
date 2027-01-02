
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  Bell,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileText,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  X
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

const navigation = {
  patient: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Medical Records", path: "/dashboard/records", icon: FileText },
    { label: "Prescriptions", path: "/dashboard/prescriptions", icon: Pill },
    { label: "Payments", path: "/dashboard/payments", icon: CreditCard },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  doctor: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Medical Records", path: "/dashboard/records", icon: FileText },
    { label: "Prescriptions", path: "/dashboard/prescriptions", icon: Pill },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  nurse: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Medical Records", path: "/dashboard/records", icon: FileText },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  receptionist: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Billing", path: "/dashboard/billing", icon: CreditCard },
    { label: "Staff", path: "/dashboard/staff", icon: Stethoscope }
  ],
  pharmacist: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Prescriptions", path: "/dashboard/prescriptions", icon: ClipboardList },
    { label: "Medicine Catalogue", path: "/dashboard/medicines", icon: Pill },
    { label: "Stock Management", path: "/dashboard/stock", icon: Activity },
    { label: "Dispensing", path: "/dashboard/dispensing", icon: FileText }
  ],
  lab_technician: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Lab Requests", path: "/dashboard/requests", icon: FlaskConical },
    { label: "Test Results", path: "/dashboard/results", icon: FileText },
    { label: "Patients", path: "/dashboard/patients", icon: Users }
  ],
  hospital_admin: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Staff Management", path: "/dashboard/staff", icon: Users },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Pharmacy", path: "/dashboard/pharmacy", icon: Pill },
    { label: "Laboratory", path: "/dashboard/laboratory", icon: FlaskConical },
    { label: "Billing", path: "/dashboard/billing", icon: CreditCard },
    { label: "Reports", path: "/dashboard/reports", icon: FileText },
    { label: "Settings", path: "/dashboard/settings", icon: Settings }
  ],
  platform_admin: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Hospitals", path: "/dashboard/hospitals", icon: Stethoscope },
    { label: "Users", path: "/dashboard/users", icon: Users },
    { label: "Staff Approvals", path: "/dashboard/approvals", icon: ShieldCheck },
    { label: "Reports", path: "/dashboard/reports", icon: FileText },
    { label: "Audit Logs", path: "/dashboard/audit-logs", icon: ClipboardList },
    { label: "Settings", path: "/dashboard/settings", icon: Settings }
  ]
};

const roleNames = {
  patient: "Patient Portal",
  doctor: "Doctor Workspace",
  nurse: "Nursing Workspace",
  receptionist: "Reception Workspace",
  pharmacist: "Pharmacy Workspace",
  lab_technician: "Laboratory Workspace",
  hospital_admin: "Hospital Administration",
  platform_admin: "Platform Administration"
};

function getInitials(name) {
  if (!name) return "AS";

  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function DashboardLayout({ children, title }) {
  const { user, role, membership, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const normalizedRole = String(role || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_")
    .replaceAll(" ", "_");

  const menu = navigation[normalizedRole] || [];

  const fullName =
    user?.full_name ||
    user?.name ||
    user?.email ||
    "Afya Smart User";

  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    (normalizedRole === "platform_admin"
      ? "Afya Smart Platform"
      : "Hospital Workspace");

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="dashboard-shell">
      {sidebarOpen && (
        <button
          type="button"
          className="dashboard-overlay"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`dashboard-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="dashboard-brand">
          <div className="dashboard-brand-mark">
            <Activity size={23} />
          </div>

          <div>
            <strong>Afya Smart</strong>
            <span>Healthcare Management</span>
          </div>

          <button
            type="button"
            className="sidebar-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-hospital">
          <span className="sidebar-hospital-label">
            CURRENT WORKSPACE
          </span>
          <strong>{hospitalName}</strong>
          <span>{roleNames[normalizedRole] || "User Workspace"}</span>
        </div>

        <nav className="dashboard-nav">
          <span className="sidebar-section-label">MENU</span>

          {menu.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path + item.label}
                to={item.path}
                end={item.path === "/dashboard"}
                className={({ isActive }) =>
                  `dashboard-nav-link ${isActive ? "active" : ""}`
                }
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="user-avatar">
              {getInitials(fullName)}
            </div>

            <div className="sidebar-user-info">
              <strong>{fullName}</strong>
              <span>{roleNames[normalizedRole] || "Account"}</span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
            <button
              type="button"
              className="mobile-menu-button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>

            <div className="topbar-heading">
              <span>Afya Smart / {roleNames[normalizedRole]}</span>
              <strong>{title || "Overview"}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <NavLink
              to="/dashboard/notifications"
              className="topbar-icon-button"
              aria-label="Notifications"
            >
              <Bell size={18} />
            </NavLink>

            <div className="topbar-avatar">
              {getInitials(fullName)}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          {children}
        </div>
      </main>
    </div>
  );
}
