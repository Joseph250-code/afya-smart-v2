
import { Navigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

import PatientDashboard from "./PatientDashboard";
import DoctorDashboard from "./DoctorDashboard";
import NurseDashboard from "./NurseDashboard";
import ReceptionistDashboard from "./ReceptionistDashboard";
import PharmacistDashboard from "./PharmacistDashboard";
import LaboratoryDashboard from "./LaboratoryDashboard";
import HospitalAdminDashboard from "./HospitalAdminDashboard";
import PlatformAdminDashboard from "./PlatformAdminDashboard";

const dashboardComponents = {
  patient: PatientDashboard,
  doctor: DoctorDashboard,
  nurse: NurseDashboard,
  receptionist: ReceptionistDashboard,
  pharmacist: PharmacistDashboard,
  lab_technician: LaboratoryDashboard,
  laboratory: LaboratoryDashboard,
  hospital_admin: HospitalAdminDashboard,
  platform_admin: PlatformAdminDashboard
};

export default function DashboardPage() {
  const { user, role, membership, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <p>Preparing your Afya Smart workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const normalizedRole = String(role || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_")
    .replaceAll(" ", "_");

  const Dashboard = dashboardComponents[normalizedRole];

  if (!Dashboard) {
    return (
      <main className="dashboard-content">
        <section className="dashboard-page-heading">
          <div>
            <h1>Workspace unavailable</h1>
            <p>
              Your account does not currently have a supported dashboard role.
              Contact your hospital administrator for assistance.
            </p>
          </div>
        </section>
        <p>
          Account role: {normalizedRole || "Not assigned"}
        </p>
      </main>
    );
  }

  if (
    normalizedRole !== "platform_admin" &&
    membership?.membership_status &&
    membership.membership_status !== "active"
  ) {
    return <Navigate to="/pending-approval" replace />;
  }

  return <Dashboard />;
}
