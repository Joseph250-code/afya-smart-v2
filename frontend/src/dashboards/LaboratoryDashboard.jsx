
import {
  FlaskConical,
  FileText,
  Users,
  CalendarDays
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function LaboratoryDashboard() {
  return (
    <RoleDashboard
      title="Laboratory Dashboard"
      roleLabel="LABORATORY WORKSPACE"
      description="Manage laboratory requests, patient tests and diagnostic results."
      metrics={[
        {
          key: "requests",
          label: "Laboratory Requests",
          endpoint: "/api/laboratory/requests",
          icon: FlaskConical
        },
        {
          key: "patients",
          label: "Patients",
          endpoint: "/api/patients",
          icon: Users
        },
        {
          key: "appointments",
          label: "Appointments",
          endpoint: "/api/appointments",
          icon: CalendarDays
        }
      ]}
      actions={[
        {
          label: "Lab Requests",
          description: "Review requested laboratory tests",
          path: "/dashboard/requests",
          icon: FlaskConical
        },
        {
          label: "Test Results",
          description: "Manage diagnostic results",
          path: "/dashboard/results",
          icon: FileText
        },
        {
          label: "Patients",
          description: "Access permitted patient details",
          path: "/dashboard/patients",
          icon: Users
        }
      ]}
      sections={[
        {
          key: "requests",
          title: "Laboratory requests",
          description: "Requests available to your laboratory account."
        },
        {
          key: "patients",
          title: "Patient directory",
          description: "Patients accessible within your hospital."
        }
      ]}
    />
  );
}
