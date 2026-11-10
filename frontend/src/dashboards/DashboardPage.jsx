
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
  Building2,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Shield,
  Users,
  X
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

import "./dashboard.css";
import "./modules/modules.css";

import {
  AppointmentsModule,
  PatientsModule,
  MedicalRecordsModule
} from "./modules/ClinicalModules";

import {
  PrescriptionsModule,
  PharmacyModule,
  LaboratoryModule,
  BillingModule
} from "./modules/OperationsModules";

import {
  HospitalAdministrationModule
} from "./modules/AdministrationModules";

import PlatformAdminModule from "./modules/PlatformAdminModule";
import HospitalRegistration from "./HospitalRegistration";

/* =========================================================
   ROLE-BASED NAVIGATION
   ========================================================= */

const navigationByRole = {
  patient: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Hospital Registration",
      path: "hospital-registration",
      icon: Building2
    },
    {
      label: "Appointments",
      path: "appointments",
      icon: CalendarDays
    },
    {
      label: "Medical records",
      path: "records",
      icon: FileText
    },
    {
      label: "Prescriptions",
      path: "prescriptions",
      icon: ClipboardList
    },
    {
      label: "Billing",
      path: "billing",
      icon: CreditCard
    }
  ],

  doctor: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Appointments",
      path: "appointments",
      icon: CalendarDays
    },
    {
      label: "Patients",
      path: "patients",
      icon: Users
    },
    {
      label: "Medical records",
      path: "records",
      icon: FileText
    },
    {
      label: "Prescriptions",
      path: "prescriptions",
      icon: ClipboardList
    },
    {
      label: "Laboratory",
      path: "laboratory",
      icon: Activity
    }
  ],

  nurse: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Appointments",
      path: "appointments",
      icon: CalendarDays
    },
    {
      label: "Patients",
      path: "patients",
      icon: Users
    },
    {
      label: "Medical records",
      path: "records",
      icon: FileText
    },
    {
      label: "Laboratory",
      path: "laboratory",
      icon: Activity
    }
  ],

  receptionist: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Appointments",
      path: "appointments",
      icon: CalendarDays
    },
    {
      label: "Patients",
      path: "patients",
      icon: Users
    },
    {
      label: "Billing",
      path: "billing",
      icon: CreditCard
    }
  ],

  pharmacist: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Prescriptions",
      path: "prescriptions",
      icon: ClipboardList
    },
    {
      label: "Pharmacy",
      path: "pharmacy",
      icon: Pill
    }
  ],

  lab_technician: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Laboratory",
      path: "laboratory",
      icon: Activity
    },
    {
      label: "Patients",
      path: "patients",
      icon: Users
    }
  ],

  hospital_admin: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Appointments",
      path: "appointments",
      icon: CalendarDays
    },
    {
      label: "Patients",
      path: "patients",
      icon: Users
    },
    {
      label: "Patient Registration Requests",
      path: "patient-registration-requests",
      icon: ClipboardCheck
    },
    {
      label: "Medical records",
      path: "records",
      icon: FileText
    },
    {
      label: "Prescriptions",
      path: "prescriptions",
      icon: ClipboardList
    },
    {
      label: "Pharmacy",
      path: "pharmacy",
      icon: Pill
    },
    {
      label: "Laboratory",
      path: "laboratory",
      icon: Activity
    },
    {
      label: "Billing",
      path: "billing",
      icon: CreditCard
    },
    {
      label: "Administration",
      path: "administration",
      icon: Shield
    }
  ],

  platform_admin: [
    {
      label: "Overview",
      path: "",
      icon: LayoutDashboard
    },
    {
      label: "Hospitals",
      path: "hospitals",
      icon: Activity
    }
  ]
};

/* =========================================================
   DASHBOARD OVERVIEW
   ========================================================= */

function DashboardOverview({
  role,
  user,
  membership
}) {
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

  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    (role === "platform_admin"
      ? "Platform workspace"
      : "Afya Smart");

  const displayName =
    user?.full_name ||
    user?.name ||
    user?.email ||
    "User";

  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Welcome, {displayName}</h1>
          <p>
            Your {roleNames[role] || "Afya Smart"} workspace is ready.
          </p>
        </div>
      </div>

      <div className="module-panel">
        <h2>Your workspace</h2>

        {role === "patient" && !membership && (
          <p>
            You have created your Afya Smart account.
            Register with a hospital to access your
            hospital-specific healthcare services.
          </p>
        )}

        <p>
          Access your assigned Afya Smart modules using
          the navigation menu.
        </p>

        <p>
          <strong>Workspace:</strong> {hospitalName}
        </p>

        <p>
          <strong>Role:</strong>{" "}
          {roleNames[role] || "Member"}
        </p>
      </div>
    </section>
  );
}

/* =========================================================
   PATIENT REGISTRATION REQUESTS
   Temporary page until the API-backed approval module
   is connected.
   ========================================================= */

function PatientRegistrationRequestsPage() {
  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Patient Registration Requests</h1>
          <p>
            Review requests from patients who want to join your hospital.
          </p>
        </div>
      </div>

      <div className="module-panel">
        <div className="dashboard-empty-state">
          <ClipboardCheck size={28} />

          <strong>Registration request management</strong>

          <span>
            This section is ready for the patient registration
            approval workflow. Pending requests, patient details,
            emergency contacts, and approval actions will appear here
            once the backend integration is connected.
          </span>
        </div>
      </div>
    </section>
  );
}

/* =========================================================
   MAIN DASHBOARD
   ========================================================= */

export default function DashboardPage() {
  const {
    user,
    role,
    membership,
    logout
  } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  const navigate = useNavigate();

  const navigation =
    navigationByRole[role] || [
      {
        label: "Overview",
        path: "",
        icon: LayoutDashboard
      }
    ];

  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    (role === "platform_admin"
      ? "Platform workspace"
      : "Afya Smart");

  const displayName =
    user?.full_name ||
    user?.name ||
    user?.email ||
    "User";

  const avatarLetter =
    displayName.charAt(0).toUpperCase();

  const closeMenu = () => {
    setMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    closeMenu();

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <div className="dashboard-shell">
      {/* Mobile navigation overlay */}
      {mobileMenuOpen && (
        <button
          type="button"
          className="dashboard-overlay"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`dashboard-sidebar ${
          mobileMenuOpen ? "sidebar-open" : ""
        }`}
      >
        {/* Brand */}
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

        {/* Hospital workspace */}
        <div className="sidebar-hospital">
          <span>WORKSPACE</span>
          <strong>{hospitalName}</strong>
        </div>

        {/* Role navigation */}
        <nav
          className="dashboard-nav"
          aria-label="Dashboard navigation"
        >
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={
                  item.path
                    ? `/dashboard/${item.path}`
                    : "/dashboard"
                }
                end={!item.path}
                className={({ isActive }) =>
                  `dashboard-nav-link ${
                    isActive ? "active" : ""
                  }`
                }
                onClick={closeMenu}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* User information and logout */}
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="topbar-avatar">
              {avatarLetter}
            </div>

            <div>
              <strong>{displayName}</strong>
              <span>
                {role?.replaceAll("_", " ") || "Member"}
              </span>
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

      {/* Main dashboard area */}
      <main className="dashboard-main">
        {/* Top navigation bar */}
        <header className="dashboard-topbar">
          <div className="topbar-heading">
            <button
              type="button"
              className="mobile-menu-button"
              aria-label="Open navigation"
              aria-expanded={mobileMenuOpen}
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
            <div
              className="topbar-avatar"
              title={displayName}
              aria-label={`Signed in as ${displayName}`}
            >
              {avatarLetter}
            </div>
          </div>
        </header>

        {/* Dashboard route content */}
        <div className="dashboard-content">
          <Routes>
            {/* Overview */}
            <Route
              index
              element={
                <DashboardOverview
                  role={role}
                  user={user}
                  membership={membership}
                />
              }
            />

            {/* Hospital registration for patients */}
            <Route
              path="hospital-registration"
              element={
                role === "patient" ? (
                  <HospitalRegistration />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />

            {/* Clinical modules */}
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

            {/* Operations modules */}
            <Route
              path="prescriptions"
              element={<PrescriptionsModule />}
            />

            <Route
              path="pharmacy"
              element={<PharmacyModule />}
            />

            <Route
              path="laboratory"
              element={<LaboratoryModule />}
            />

            <Route
              path="billing"
              element={<BillingModule />}
            />

            {/* Patient registration approvals */}
            <Route
              path="patient-registration-requests"
              element={
                role === "hospital_admin" ? (
                  <PatientRegistrationRequestsPage />
                ) : (
                  <Navigate to="/unauthorized" replace />
                )
              }
            />

            {/* Hospital administration */}
            <Route
              path="administration"
              element={
                role === "hospital_admin" ? (
                  <HospitalAdministrationModule />
                ) : (
                  <Navigate to="/unauthorized" replace />
                )
              }
            />

            {/* Global platform administration */}
            <Route
              path="hospitals"
              element={
                role === "platform_admin" ? (
                  <PlatformAdminModule />
                ) : (
                  <Navigate to="/unauthorized" replace />
                )
              }
            />

            {/* Unknown dashboard routes */}
            <Route
              path="*"
              element={
                <Navigate to="/dashboard" replace />
              }
            />
          </Routes>
        </div>
      </main>
    </div>
  );
}
