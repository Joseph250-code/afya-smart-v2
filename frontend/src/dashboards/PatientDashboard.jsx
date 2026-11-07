
import {
  CalendarDays,
  FileText,
  Pill,
  CreditCard
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function PatientDashboard() {
  return (
    <RoleDashboard
      title="Patient Dashboard"
      roleLabel="PATIENT PORTAL"
      description="View your appointments, health information, prescriptions and payments."
      metrics={[
        {
          key: "appointments",
          label: "Appointments",
          endpoint: "/api/appointments",
          icon: CalendarDays,
          caption: "Appointments available to your account"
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
        },
        {
          key: "invoices",
          label: "Invoices",
          endpoint: "/api/billing/invoices/mine",
          icon: CreditCard
        }
      ]}
      actions={[
        {
          label: "Book Appointment",
          description: "Request a consultation",
          path: "/dashboard/appointments",
          icon: CalendarDays
        },
        {
          label: "Medical Records",
          description: "View your health history",
          path: "/dashboard/records",
          icon: FileText
        },
        {
          label: "Prescriptions",
          description: "Review prescribed medicines",
          path: "/dashboard/prescriptions",
          icon: Pill
        },
        {
          label: "Payments",
          description: "View invoices and payment status",
          path: "/dashboard/payments",
          icon: CreditCard
        }
      ]}
      sections={[
        {
          key: "appointments",
          title: "Your appointments",
          description: "Appointments associated with your account."
        },
        {
          key: "prescriptions",
          title: "Your prescriptions",
          description: "Prescriptions issued to your account."
        }
      ]}
    />
  );
}
