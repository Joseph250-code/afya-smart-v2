
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function ProtectedRoute({ allowedRoles }) {
  const {
    isAuthenticated,
    loading,
    role,
    membership,
    hospital,
    user,
    isPlatformAdmin
  } = useAuth();

  const location = useLocation();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <p>Preparing your Afya Smart workspace...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  const isAdmin = isPlatformAdmin || role === "platform_admin";

  const isPendingApproval =
    membership?.membership_status === "pending" ||
    user?.approval_status === "pending";

  const isRejected =
    membership?.membership_status === "rejected" ||
    user?.approval_status === "rejected";

  const isSuspended =
    membership?.membership_status === "suspended" ||
    user?.account_status === "suspended" ||
    hospital?.status === "suspended";

  const isPendingPage =
    location.pathname === "/pending-approval";

  const isUnauthorizedPage =
    location.pathname === "/unauthorized";

  if (isUnauthorizedPage) {
    return <Outlet />;
  }

  if (isPendingApproval && !isAdmin) {
    if (!isPendingPage) {
      return <Navigate to="/pending-approval" replace />;
    }

    return <Outlet />;
  }

  if (isRejected || isSuspended) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (
    !isAdmin &&
    membership &&
    membership.membership_status !== "active"
  ) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (
    !isAdmin &&
    membership &&
    hospital &&
    hospital.status !== "active"
  ) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (isPendingPage && !isPendingApproval) {
    return <Navigate to="/dashboard" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
