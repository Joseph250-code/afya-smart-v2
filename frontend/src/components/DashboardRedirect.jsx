
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import ProtectedRoute from "../components/ProtectedRoute";
import AccessDenied from "../components/AccessDenied";
import { getPrimaryRole } from "../utils/authAccess.js";

const dashboardPaths = {
  patient: "/dashboard/patient",
  doctor: "/dashboard/doctor",
  nurse: "/dashboard/nurse",
  pharmacist: "/dashboard/pharmacist",
  lab_technician: "/dashboard/lab_technician",
  receptionist: "/dashboard/receptionist",
  hospital_admin: "/dashboard/hospital_admin",
  platform_admin: "/dashboard/platform_admin"
};

function DashboardDestination() {
  const { user } = useAuth();
  const role = getPrimaryRole(user);
  const destination = dashboardPaths[role];

  if (!destination) {
    return <AccessDenied />;
  }

  return <Navigate to={destination} replace />;
}

export default function DashboardRedirect() {
  return (
    <ProtectedRoute>
      <DashboardDestination />
    </ProtectedRoute>
  );
}
