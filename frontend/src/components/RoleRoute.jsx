
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import ProtectedRoute from "./ProtectedRoute";
import AccessDenied from "./AccessDenied";
import { getPrimaryRole, normalizeRole } from "../utils/authAccess.js";

export default function RoleRoute({ children }) {
  const { user } = useAuth();
  const { role: requestedRole } = useParams();
  const location = useLocation();

  const actualRole = getPrimaryRole(user);
  const requested = normalizeRole(requestedRole);

  if (!actualRole || actualRole !== requested) {
    return <AccessDenied />;
  }

  return (
    <ProtectedRoute>
      {children}
    </ProtectedRoute>
  );
}
