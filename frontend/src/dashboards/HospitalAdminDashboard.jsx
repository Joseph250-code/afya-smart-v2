
import {
  Users,
  CalendarDays,
  Pill,
  CreditCard,
  FileText,
  FlaskConical,
  ClipboardCheck
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function HospitalAdminDashboard() {
  return (
    <RoleDashboard
      title="Hospital Administration"
      roleLabel="HOSPITAL MANAGEMENT"
      description="Oversee hospital operations, staff, patients and healthcare services."

      metrics={[
        {
          key: "staff",
          label: "Staff",
          endpoint: "/api/staff",
          icon: Users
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
        },
        {
          key: "invoices",
          label: "Invoices",
          endpoint: "/api/billing/invoices",
          icon: CreditCard
        }
      ]}

      actions={[
        {
          label: "Staff Management",
          description: "Manage hospital personnel and approvals",
          path: "/dashboard/staff",
          icon: Users
        },
        {
          label: "Patient Management",
          description: "Access hospital patient records",
          path: "/dashboard/patients",
          icon: Users
        },
        {
          label: "Patient Registration Requests",
          description: "Review, approve or reject patients requesting to join your hospital",
          path: "/dashboard/patient-registration-requests",
          icon: ClipboardCheck
        },
        {
          label: "Appointments",
          description: "Oversee hospital appointments",
          path: "/dashboard/appointments",
          icon: CalendarDays
        },
        {
          label: "Pharmacy",
          description: "Manage pharmacy operations",
          path: "/dashboard/pharmacy",
          icon: Pill
        },
        {
          label: "Laboratory",
          description: "Oversee laboratory services",
          path: "/dashboard/laboratory",
          icon: FlaskConical
        },
        {
          label: "Billing",
          description: "Manage invoices and payments",
          path: "/dashboard/billing",
          icon: CreditCard
        },
        {
          label: "Reports",
          description: "Review hospital operational reports",
          path: "/dashboard/reports",
          icon: FileText
        }
      ]}

      sections={[
        {
          key: "staff",
          title: "Hospital staff",
          description: "Staff records available to your administrator account."
        },
        {
          key: "appointments",
          title: "Hospital appointments",
          description: "Appointment records within your hospital."
        },
        {
          key: "invoices",
          title: "Billing overview",
          description: "Invoices available within your hospital."
        }
      ]}
    />
  );
}
