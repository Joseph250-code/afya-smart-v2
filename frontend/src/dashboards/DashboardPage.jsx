
import { useState } from "react";
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate
} from "react-router-dom";
import {
  Activity,
  CalendarDays,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Users,
  X
} from "lucide-react";

import { useAuth } from "../contexts/AuthContext";
import {
  AppointmentsModule,
  PatientsModule,
  MedicalRecordsModule
} from "./modules/ClinicalModules";

const navigationByRole = {
  patient: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Medical records", path: "records", icon: FileText }
  ],
  doctor: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    { label: "Medical records", path: "records", icon: FileText }
  ],
  nurse: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    { label: "Medical records", path: "records", icon: FileText }
  ],
  receptionist: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users }
  ],
  pharmacist: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Prescriptions", path: "prescriptions", icon: ClipboardList },
    { label: "Pharmacy", path: "pharmacy", icon: Pill }
  ],
  lab_technician: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Laboratory", path: "laboratory", icon: Activity },
    { label: "Patients", path: "patients", icon: Users }
  ],
  hospital_admin: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    { label: "Medical records", path: "records", icon: FileText },
    { label: "Administration", path: "administration", icon: ClipboardList }
  ],
  platform_admin: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Hospitals", path: "hospitals", icon: Activity },
    { label: "Administration", path: "administration", icon: ClipboardList }
  ]
};

function DashboardOverview({ role, user }) {
  const roleNames = {
    patient: "Patient",
    doctor: "Doctor",
    nurse: "Nurse",
    receptionist: "Receptionist",
    pharmacist: "Pharmacist",
    lab_technician: "Laboratory technician",
    hospital_admin: "Hospital administrator",
    platform_admin: "Platform administrator"
  };

  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Welcome, {user?.full_name || user?.name || "there"}</h1>
          <p>
            Your {roleNames[role] || "Afya Smart"} workspace is ready.
          </p>
        </div>
      </div>

      <div className="module-panel">
        <h2>Your workspace</h2>
        <p>
          Use the navigation menu to access your assigned healthcare
          management modules. Your available actions depend on your
          hospital role and permissions.
        </p>
      </div>
    </section>
  );
}

function ComingSoon({ title }) {
  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>{title}</h1>
          <p>This module will be connected in the next implementation stage.</p>
        </div>
      </div>
      <div className="module-panel">
        <p>
          The module entry is ready. Its data workflows and backend
          integration are being added next.
        </p>
      </div>
    </section>
  );
}

export default function DashboardPage() {
  const { user, role, membership, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  const navigation = navigationByRole[role] || [
    { label: "Overview", path: "", icon: LayoutDashboard }
  ];

  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    "Afya Smart";

  const closeMenu = () => setMobileMenuOpen(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="dashboard-shell">
      {mobileMenuOpen && (
        <button
          type="button"
          className="dashboard-overlay"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      )}

      <aside className={`dashboard-sidebar ${mobileMenuOpen ? "sidebar-open" : ""}`}>
        <div className="dashboard-brand">
          <div className="brand-mark">A+</div>
          <div>
            <strong>Afya Smart</strong>
            <span>Healthcare platform</span>
          </div>
          <button
            type="button"
            className="mobile-menu-close"
            aria-label="Close menu"
            onClick={closeMenu}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-hospital">
          <span>WORKSPACE</span>
          <strong>{hospitalName}</strong>
        </div>

        <nav className="dashboard-nav">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path ? `/dashboard/${item.path}` : "/dashboard"}
                end={!item.path}
                className={({ isActive }) =>
                  `dashboard-nav-link ${isActive ? "active" : ""}`
                }
                onClick={closeMenu}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="topbar-avatar">
              {(user?.full_name || user?.name || "U")
                .charAt(0)
                .toUpperCase()}
            </div>
            <div>
              <strong>{user?.full_name || user?.name || "User"}</strong>
              <span>{role?.replaceAll("_", " ") || "Member"}</span>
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
          <div className="topbar-heading">
            <button
              type="button"
              className="mobile-menu-button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={21} />
            </button>
            <div>
              <span>Afya Smart workspace</span>
              <strong>{hospitalName}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="topbar-avatar">
              {(user?.full_name || user?.name || "U")
                .charAt(0)
                .toUpperCase()}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <Routes>
            <Route
              index
              element={<DashboardOverview role={role} user={user} />}
            />

            <Route
              path="appointments"
              element={<AppointmentsModule />}
            />

            <Route
              path="patients"
              element={<PatientsModule />}
            />

            <Route
              path="records"
              element={<MedicalRecordsModule />}
            />

            <Route
              path="prescriptions"
              element={<ComingSoon title="Prescriptions" />}
            />

            <Route
              path="pharmacy"
              element={<ComingSoon title="Pharmacy management" />}
            />

            <Route
              path="laboratory"
              element={<ComingSoon title="Laboratory" />}
            />

            <Route
              path="administration"
              element={<ComingSoon title="Administration" />}
            />

            <Route
              path="hospitals"
              element={<ComingSoon title="Hospital management" />}
            />

            <Route
              path="*"
              element={<Navigate to="/dashboard" replace />}
            />
          </Routes>
        </div>
      </main>
    </div>
  );
}
