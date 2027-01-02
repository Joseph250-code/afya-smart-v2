
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  Link
} from "react-router-dom";

import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";

import MarketingHome from "./components/PortfolioHome";
import DashboardPage from "./dashboards/DashboardPage";

import Login from "./pages/SignIn";
import PatientRegistration from "./pages/PatientRegistration";
import StaffRegistration from "./pages/StaffRegistration";
import RegistrationChoice from "./pages/RegistrationChoice";
import HospitalApplication from "./pages/HospitalApplication";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";

function DashboardRedirect() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <p>Preparing your Afya Smart workspace...</p>
      </div>
    );
  }

  return (
    <Navigate
      to={isAuthenticated ? "/dashboard" : "/login"}
      replace
    />
  );
}

function PendingApprovalPage() {
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    window.location.href = "/login";
  };

  return (
    <main className="loading-screen">
      <div className="dashboard-metric-icon">
        <span>!</span>
      </div>

      <h2>Account awaiting approval</h2>

      <p>
        Your professional account has been registered but has not yet
        received approval from the hospital administrator.
      </p>

      {user?.email && (
        <p>Registered account: {user.email}</p>
      )}

      <button
        type="button"
        className="primary-button"
        onClick={handleLogout}
      >
        Sign out
      </button>
    </main>
  );
}

function UnauthorizedPage() {
  return (
    <main className="loading-screen">
      <h2>Access denied</h2>

      <p>
        Your account does not have permission to access this section.
        Contact your hospital administrator if you believe this is an error.
      </p>

      <Link to="/dashboard" className="primary-button">
        Return to dashboard
      </Link>
    </main>
  );
}

function NotFoundPage() {
  return (
    <main className="loading-screen">
      <h2>Page not found</h2>

      <p>
        The page you are looking for does not exist or may have been moved.
      </p>

      <Link to="/" className="primary-button">
        Return home
      </Link>
    </main>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/" element={<MarketingHome />} />

      <Route path="/login" element={<Login />} />
      <Route path="/signin" element={<Login />} />
      <Route path="/sign-in" element={<Login />} />
      <Route path="/register" element={<RegistrationChoice />} />

      <Route
        path="/register/patient"
        element={<PatientRegistration />}
      />

      <Route
        path="/register/staff"
        element={<StaffRegistration />}
      />

      <Route
        path="/register/hospital"
        element={<HospitalApplication />}
      />

      <Route
        path="/forgot-password"
        element={<ForgotPassword />}
      />

      <Route
        path="/reset-password"
        element={<ResetPassword />}
      />

      <Route path="/app" element={<DashboardRedirect />} />

      {/* Protected application pages */}
      <Route element={<ProtectedRoute />}>
        <Route
          path="/dashboard/*"
          element={<DashboardPage />}
        />

        <Route
          path="/pending-approval"
          element={<PendingApprovalPage />}
        />

        <Route
          path="/unauthorized"
          element={<UnauthorizedPage />}
        />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<NotFoundPage />} />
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
