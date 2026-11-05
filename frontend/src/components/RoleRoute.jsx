
import { useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import ProtectedRoute from "./ProtectedRoute";
import AccessDenied from "./AccessDenied";
import { getPrimaryRole, normalizeRole } from "../utils/authAccess.js";

function RoleCheck({ children }) {
  const { user } = useAuth();
  const { role: requestedRole } = useParams();

  const actualRole = getPrimaryRole(user);
  const requested = normalizeRole(requestedRole);

  if (!actualRole || actualRole !== requested) {
    return <AccessDenied />;
  }

  return children;
}

export default function RoleRoute({ children }) {
  return (
    <ProtectedRoute>
      <RoleCheck>{children}</RoleCheck>
    </ProtectedRoute>
  );
}
