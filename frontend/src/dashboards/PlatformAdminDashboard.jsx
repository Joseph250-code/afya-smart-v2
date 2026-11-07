
import {
  Building2,
  Users,
  ShieldCheck,
  FileText,
  ClipboardList
} from "lucide-react";

import RoleDashboard from "./RoleDashboard";

export default function PlatformAdminDashboard() {
  return (
    <RoleDashboard
      title="Platform Administration"
      roleLabel="GLOBAL PLATFORM MANAGEMENT"
      description="Oversee registered hospitals, platform users, staff approvals and system activity."
      metrics={[
        {
          key: "hospitals",
          label: "Hospitals",
          endpoint: "/api/platform/hospitals",
          icon: Building2
        },
        {
          key: "staff",
          label: "Staff Applications",
          endpoint: "/api/platform/staff-applications",
          icon: ShieldCheck
        },
        {
          key: "patients",
          label: "Users",
          endpoint: "/api/platform/users",
          icon: Users
        }
      ]}
      actions={[
        {
          label: "Hospital Management",
          description: "Manage registered healthcare institutions",
          path: "/dashboard/hospitals",
          icon: Building2
        },
        {
          label: "User Management",
          description: "Review platform user accounts",
          path: "/dashboard/users",
          icon: Users
        },
        {
          label: "Staff Approvals",
          description: "Review professional staff applications",
          path: "/dashboard/approvals",
          icon: ShieldCheck
        },
        {
          label: "Platform Reports",
          description: "Review platform-wide reports",
          path: "/dashboard/reports",
          icon: FileText
        },
        {
          label: "Audit Logs",
          description: "Review recorded system activity",
          path: "/dashboard/audit-logs",
          icon: ClipboardList
        }
      ]}
      sections={[
        {
          key: "hospitals",
          title: "Registered hospitals",
          description: "Hospitals available to the platform administrator."
        },
        {
          key: "staff",
          title: "Staff applications",
          description: "Professional staff applications available for review."
        }
      ]}
    />
  );
}
