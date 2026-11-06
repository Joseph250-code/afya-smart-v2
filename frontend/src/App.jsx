
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes
} from "react-router-dom";

import { AuthProvider, useAuth } from "./contexts/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import MarketingHome from "./components/MarketingHome";
import AuthPage from "./components/AuthPage";

function DashboardRedirect() {
  const { role, loading, membership } = useAuth();

  if (loading) {
    return <div className="loading-screen">Loading workspace...</div>;
  }

  if (!membership && role !== "platform_admin") {
    return <Navigate to="/pending-approval" replace />;
  }

  const destinations = {
    patient: "/dashboard/patient",
    doctor: "/dashboard/doctor",
    nurse: "/dashboard/nurse",
    receptionist: "/dashboard/receptionist",
    pharmacist: "/dashboard/pharmacist",
    lab_technician: "/dashboard/laboratory",
    hospital_admin: "/dashboard/hospital-admin",
    platform_admin: "/dashboard/platform-admin"
  };

  return (
    <Navigate
      to={destinations[role] || "/unauthorized"}
      replace
    />
  );
}

function DashboardPlaceholder({ title }) {
  const { user, logout } = useAuth();

  return (
    <div className="dashboard-placeholder">
      <header className="dashboard-topbar">
        <div className="brand">
          <span className="brand-symbol">A+</span>
          <span>Afya<span className="brand-light">Smart</span></span>
        </div>

        <button className="button button-secondary" onClick={logout}>
          Sign out
        </button>
      </header>

      <main className="dashboard-placeholder-content">
        <span className="section-eyebrow">AFYA SMART WORKSPACE</span>
        <h1>{title}</h1>
        <p>
          Welcome{user?.full_name ? `, ${user.full_name}` : ""}.
          Your workspace is being prepared.
        </p>
        <div className="dashboard-coming">
          The full dashboard modules will be connected in the next build batch.
        </div>
      </main>
    </div>
  );
}

function PendingApproval() {
  const { logout } = useAuth();

  return (
    <main className="simple-state-page">
      <div className="simple-state-card">
        <div className="state-symbol">◷</div>
        <h1>Account awaiting approval</h1>
        <p>
          Your professional account must be approved by the hospital
          administrator before you can access the staff workspace.
        </p>
        <button className="button button-primary" onClick={logout}>
          Sign out
        </button>
      </div>
    </main>
  );
}

function Unauthorized() {
  return (
    <main className="simple-state-page">
      <div className="simple-state-card">
        <div className="state-symbol">!</div>
        <h1>Access restricted</h1>
        <p>
          Your account does not have permission to access this workspace.
        </p>
        <a href="/dashboard" className="button button-primary">
          Return to dashboard
        </a>
      </div>
    </main>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<MarketingHome />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardRedirect />} />

        <Route
          element={
            <ProtectedRoute allowedRoles={["patient"]} />
          }
        >
          <Route
            path="/dashboard/patient"
            element={<DashboardPlaceholder title="Patient dashboard" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["doctor"]} />
          }
        >
          <Route
            path="/dashboard/doctor"
            element={<DashboardPlaceholder title="Doctor dashboard" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["nurse"]} />
          }
        >
          <Route
            path="/dashboard/nurse"
            element={<DashboardPlaceholder title="Nurse dashboard" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["receptionist"]} />
          }
        >
          <Route
            path="/dashboard/receptionist"
            element={<DashboardPlaceholder title="Receptionist dashboard" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["pharmacist"]} />
          }
        >
          <Route
            path="/dashboard/pharmacist"
            element={<DashboardPlaceholder title="Pharmacy dashboard" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["lab_technician"]} />
          }
        >
          <Route
            path="/dashboard/laboratory"
            element={<DashboardPlaceholder title="Laboratory dashboard" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["hospital_admin"]} />
          }
        >
          <Route
            path="/dashboard/hospital-admin"
            element={<DashboardPlaceholder title="Hospital administration" />}
          />
        </Route>

        <Route
          element={
            <ProtectedRoute allowedRoles={["platform_admin"]} />
          }
        >
          <Route
            path="/dashboard/platform-admin"
            element={<DashboardPlaceholder title="Platform administration" />}
          />
        </Route>
      </Route>

      <Route
        path="/pending-approval"
        element={<PendingApproval />}
      />

      <Route path="/unauthorized" element={<Unauthorized />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
