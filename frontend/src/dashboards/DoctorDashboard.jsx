
import {
  CalendarDays,
  Users,
  FileText,
  Pill
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function DoctorDashboard() {
  return (
    <RoleDashboard
      title="Doctor Dashboard"
      roleLabel="CLINICAL WORKSPACE"
      description="Manage consultations, appointments, patient records and prescriptions."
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
        },
        {
          key: "prescriptions",
          label: "Prescriptions",
          endpoint: "/api/prescriptions",
          icon: Pill
        }
      ]}
      actions={[
        {
          label: "Appointments",
          description: "Review and manage consultations",
          path: "/dashboard/appointments",
          icon: CalendarDays
        },
        {
          label: "Patient Directory",
          description: "Access permitted patient profiles",
          path: "/dashboard/patients",
          icon: Users
        },
        {
          label: "Medical Records",
          description: "Create and review clinical records",
          path: "/dashboard/records",
          icon: FileText
        },
        {
          label: "Prescriptions",
          description: "Create and review prescriptions",
          path: "/dashboard/prescriptions",
          icon: Pill
        }
      ]}
      sections={[
        {
          key: "appointments",
          title: "Appointment list",
          description: "Appointments available to your clinical account."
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
