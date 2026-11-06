
import {
  Pill,
  ClipboardList,
  Activity,
  Users
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function PharmacistDashboard() {
  return (
    <RoleDashboard
      title="Pharmacy Dashboard"
      roleLabel="PHARMACY WORKSPACE"
      description="Manage prescriptions, medicine inventory and dispensing activities."
      metrics={[
        {
          key: "prescriptions",
          label: "Prescriptions",
          endpoint: "/api/prescriptions",
          icon: ClipboardList
        },
        {
          key: "medicines",
          label: "Medicine Catalogue",
          endpoint: "/api/pharmacy/medicines",
          icon: Pill
        },
        {
          key: "patients",
          label: "Patients",
          endpoint: "/api/patients",
          icon: Users
        }
      ]}
      actions={[
        {
          label: "Prescriptions",
          description: "Review prescriptions awaiting pharmacy action",
          path: "/dashboard/prescriptions",
          icon: ClipboardList
        },
        {
          label: "Medicine Catalogue",
          description: "View available medicines",
          path: "/dashboard/medicines",
          icon: Pill
        },
        {
          label: "Stock Management",
          description: "Manage hospital medicine inventory",
          path: "/dashboard/stock",
          icon: Activity
        },
        {
          label: "Dispensing",
          description: "Access prescription dispensing",
          path: "/dashboard/dispensing",
          icon: Users
        }
      ]}
      sections={[
        {
          key: "prescriptions",
          title: "Prescription queue",
          description: "Prescriptions accessible to your pharmacy account."
        },
        {
          key: "medicines",
          title: "Medicine catalogue",
          description: "Medicines registered in your hospital catalogue."
        }
      ]}
    />
  );
}
