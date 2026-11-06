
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
  UserRound,
  Users,
  X
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

const navigation = {
  patient: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Medical records", path: "/dashboard/records", icon: FileText },
    { label: "Prescriptions", path: "/dashboard/prescriptions", icon: Pill },
    { label: "Payments", path: "/dashboard/billing", icon: CreditCard },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  doctor: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Medical records", path: "/dashboard/records", icon: FileText },
    { label: "Prescriptions", path: "/dashboard/prescriptions", icon: Pill },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  nurse: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Medical records", path: "/dashboard/records", icon: FileText },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  receptionist: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Billing", path: "/dashboard/billing", icon: CreditCard },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  pharmacist: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Prescriptions", path: "/dashboard/prescriptions", icon: ClipboardList },
    { label: "Medicine stock", path: "/dashboard/stock", icon: Pill },
    { label: "Stock movements", path: "/dashboard/stock-movements", icon: Activity },
    { label: "Notifications", path: "/dashboard/notifications", icon: Bell }
  ],
  lab_technician: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Lab requests", path: "/dashboard/laboratory", icon: FlaskConical },
    { label: "Patients", path: "/dashboard/patients", icon: Users },
    { label: "Reports", path: "/dashboard/reports", icon: FileText }
  ],
  hospital_admin: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Staff", path: "/dashboard/staff", icon: Users },
    { label: "Patients", path: "/dashboard/patients", icon: UserRound },
    { label: "Appointments", path: "/dashboard/appointments", icon: CalendarDays },
    { label: "Pharmacy", path: "/dashboard/stock", icon: Pill },
    { label: "Billing", path: "/dashboard/billing", icon: CreditCard },
    { label: "Reports", path: "/dashboard/reports", icon: FileText },
    { label: "Audit logs", path: "/dashboard/audit-logs", icon: ShieldCheck },
    { label: "Settings", path: "/dashboard/settings", icon: Settings }
  ],
  platform_admin: [
    { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
    { label: "Hospitals", path: "/dashboard/hospitals", icon: Activity },
    { label: "Users", path: "/dashboard/users", icon: Users },
    { label: "Staff approvals", path: "/dashboard/staff", icon: ShieldCheck },
    { label: "Reports", path: "/dashboard/reports", icon: FileText },
    { label: "Audit logs", path: "/dashboard/audit-logs", icon: ClipboardList },
    { label: "Settings", path: "/dashboard/settings", icon: Settings }
  ]
};

const roleLabels = {
  patient: "Patient",
  doctor: "Doctor",
  nurse: "Nurse",
  receptionist: "Receptionist",
  pharmacist: "Pharmacist",
  lab_technician: "Laboratory technician",
  hospital_admin: "Hospital administrator",
  platform_admin: "Platform administrator"
};

export default function DashboardLayout({ children, title, subtitle }) {
  const { user, membership, role, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const links = navigation[role] || navigation.patient;
  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    user?.hospital?.name ||
    (role === "platform_admin" ? "Afya Smart Platform" : "Hospital workspace");

  const fullName = user?.full_name || user?.name || user?.email || "Account";
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="dashboard-shell">
      {mobileOpen && (
        <button
          className="dashboard-overlay"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside className={`dashboard-sidebar ${mobileOpen ? "open" : ""}`}>
        <div className="dashboard-brand">
          <div className="dashboard-brand-mark">
            <Activity size={22} />
          </div>
          <div>
            <strong>Afya Smart</strong>
            <span>Healthcare platform</span>
          </div>
          <button
            className="sidebar-close"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-hospital">
          <span className="sidebar-hospital-label">WORKSPACE</span>
          <strong>{hospitalName}</strong>
          <span>{roleLabels[role] || "Staff member"}</span>
        </div>

        <nav className="dashboard-nav">
          <span className="sidebar-section-label">MENU</span>
          {links.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end={path === "/dashboard"}
              className={({ isActive }) =>
                `dashboard-nav-link ${isActive ? "active" : ""}`
              }
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="user-avatar">{initials || "AS"}</div>
            <div className="sidebar-user-info">
              <strong>{fullName}</strong>
              <span>{roleLabels[role] || "User"}</span>
            </div>
          </div>
          <button className="sidebar-logout" onClick={handleLogout}>
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            className="mobile-menu-button"
            aria-label="Open navigation"
            onClick={() => setMobileOpen(true)}
          >
            <Menu size={22} />
          </button>

          <div className="topbar-heading">
            <span>{hospitalName}</span>
            <strong>{title || "Dashboard"}</strong>
          </div>

          <div className="topbar-actions">
            <NavLink
              to="/dashboard/notifications"
              className="topbar-icon-button"
              aria-label="Notifications"
            >
              <Bell size={19} />
            </NavLink>
            <div className="topbar-avatar">{initials || "AS"}</div>
          </div>
        </header>

        <section className="dashboard-content">
          {(title || subtitle) && (
            <div className="dashboard-page-heading">
              <div>
                <h1>{title || "Overview"}</h1>
                {subtitle && <p>{subtitle}</p>}
              </div>
            </div>
          )}
          {children}
        </section>
      </main>
    </div>
  );
}
