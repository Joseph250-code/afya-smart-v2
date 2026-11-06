
import {
  CalendarDays,
  Users,
  CreditCard,
  Stethoscope
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function ReceptionistDashboard() {
  return (
    <RoleDashboard
      title="Reception Dashboard"
      roleLabel="FRONT DESK WORKSPACE"
      description="Coordinate patient registration, appointments and billing activities."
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
          key: "invoices",
          label: "Invoices",
          endpoint: "/api/billing/invoices",
          icon: CreditCard
        }
      ]}
      actions={[
        {
          label: "Appointments",
          description: "Manage patient bookings",
          path: "/dashboard/appointments",
          icon: CalendarDays
        },
        {
          label: "Patient Registration",
          description: "Access patient registration records",
          path: "/dashboard/patients",
          icon: Users
        },
        {
          label: "Billing",
          description: "Review invoices and payment status",
          path: "/dashboard/billing",
          icon: CreditCard
        },
        {
          label: "Staff Directory",
          description: "View available hospital staff",
          path: "/dashboard/staff",
          icon: Stethoscope
        }
      ]}
      sections={[
        {
          key: "appointments",
          title: "Appointment schedule",
          description: "Bookings available to the reception team."
        },
        {
          key: "invoices",
          title: "Recent invoices",
          description: "Billing records accessible to your account."
        }
      ]}
    />
  );
}
