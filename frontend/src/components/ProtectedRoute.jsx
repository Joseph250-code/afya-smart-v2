
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import {
  getPrimaryRole,
  getStaffAccessState,
  isAccountBlocked,
  isStaffRole
} from "../utils/authAccess.js";
import AccessPending from "./AccessPending";

export default function ProtectedRoute({ children }) {
  const { user, isLoading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <main className="access-page">
        <div className="access-loading">
          <div className="access-spinner" />
          <p>Restoring your secure session...</p>
        </div>
      </main>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  if (isAccountBlocked(user)) {
    return <AccessPending status="blocked" />;
  }

  const role = getPrimaryRole(user);

  if (isStaffRole(role)) {
    const accessState = getStaffAccessState(user);

    if (accessState !== "approved") {
      return <AccessPending status={accessState} />;
    }
  }

  return children;
}
