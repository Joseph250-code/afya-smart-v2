
import {
  CalendarDays,
  Users,
  FileText,
  Activity
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function NurseDashboard() {
  return (
    <RoleDashboard
      title="Nursing Dashboard"
      roleLabel="NURSING WORKSPACE"
      description="Coordinate patient care, review appointments and maintain nursing records."
      metrics={[
        {
          key: "appointments",
          label: "Appointments",
          endpoint: "/api/appointments",
          icon: CalendarDays
        },
        {
          key: "patients",
          label: "Patients",
          endpoint: "/api/patients",
          icon: Users
        },
        {
          key: "records",
          label: "Medical Records",
          endpoint: "/api/medical-records",
          icon: FileText
        }
      ]}
      actions={[
        {
          label: "Appointments",
          description: "View scheduled patient visits",
          path: "/dashboard/appointments",
          icon: CalendarDays
        },
        {
          label: "Patients",
          description: "Access permitted patient profiles",
          path: "/dashboard/patients",
          icon: Users
        },
        {
          label: "Clinical Records",
          description: "Review and update nursing records",
          path: "/dashboard/records",
          icon: FileText
        },
        {
          label: "Notifications",
          description: "Review care-related notifications",
          path: "/dashboard/notifications",
          icon: Activity
        }
      ]}
      sections={[
        {
          key: "appointments",
          title: "Patient appointments",
          description: "Scheduled appointments available to nursing staff."
        },
        {
          key: "patients",
          title: "Patient directory",
          description: "Patients accessible within your assigned hospital."
        }
      ]}
    />
  );
}
