
import { useNavigate, useParams } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CalendarDays,
  ClipboardList,
  FileText,
  FlaskConical,
  HeartPulse,
  LogOut,
  Package,
  Pill,
  Settings,
  ShieldCheck,
  Stethoscope,
  Users,
  Wallet
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { getPrimaryRole } from "../utils/authAccess.js";
import "./dashboard.css";

const dashboardConfig = {
  patient: {
    title: "Patient dashboard",
    description: "Manage your healthcare journey and stay informed.",
    icon: HeartPulse,
    modules: [
      {
        title: "My appointments",
        description: "View upcoming appointments and appointment history.",
        icon: CalendarDays
      },
      {
        title: "Medical records",
        description: "Access medical records released to your account.",
        icon: FileText
      },
      {
        title: "Prescriptions",
        description: "View prescriptions and medication instructions.",
        icon: Pill
      },
      {
        title: "Laboratory results",
        description: "Access laboratory results released by your healthcare team.",
        icon: FlaskConical
      },
      {
        title: "Payments",
        description: "View invoices, payment status and receipts.",
        icon: Wallet
      },
      {
        title: "Health profile",
        description: "Manage your personal and emergency contact information.",
        icon: Users
      }
    ]
  },
  doctor: {
    title: "Doctor dashboard",
    description: "Coordinate patient care and clinical activities.",
    icon: Stethoscope,
    modules: [
      {
        title: "My patients",
        description: "Access patients assigned to your hospital and clinical responsibilities.",
        icon: Users
      },
      {
        title: "Appointments",
        description: "Review and manage your appointment schedule.",
        icon: CalendarDays
      },
      {
        title: "Medical records",
        description: "Create and review authorised clinical records.",
        icon: FileText
      },
      {
        title: "Prescriptions",
        description: "Create prescriptions and review medication history.",
        icon: Pill
      },
      {
        title: "Laboratory requests",
        description: "Request investigations and review released results.",
        icon: FlaskConical
      },
      {
        title: "Clinical reports",
        description: "Review patient progress and clinical documentation.",
        icon: ClipboardList
      }
    ]
  },
  nurse: {
    title: "Nursing dashboard",
    description: "Coordinate patient observations and nursing care.",
    icon: HeartPulse,
    modules: [
      {
        title: "Patient care",
        description: "View patients assigned to your nursing responsibilities.",
        icon: Users
      },
      {
        title: "Appointments and queues",
        description: "Review patient appointments and care queues.",
        icon: CalendarDays
      },
      {
        title: "Vitals and observations",
        description: "Record authorised patient observations and vital signs.",
        icon: Activity
      },
      {
        title: "Medication administration",
        description: "Record medication administration against authorised instructions.",
        icon: Pill
      },
      {
        title: "Clinical instructions",
        description: "Review instructions from authorised healthcare professionals.",
        icon: ClipboardList
      },
      {
        title: "Nursing reports",
        description: "Review and maintain nursing documentation.",
        icon: FileText
      }
    ]
  },
  pharmacist: {
    title: "Pharmacy dashboard",
    description: "Manage prescriptions, dispensing and pharmacy inventory.",
    icon: Pill,
    modules: [
      {
        title: "Prescription queue",
        description: "Review prescriptions submitted by authorised prescribers.",
        icon: ClipboardList
      },
      {
        title: "Dispensing",
        description: "Manage prescription fulfilment and dispensing records.",
        icon: Pill
      },
      {
        title: "Inventory",
        description: "Monitor medicine quantities, batches and expiry dates.",
        icon: Package
      },
      {
        title: "Suppliers",
        description: "Manage pharmacy suppliers and stock orders.",
        icon: Users
      },
      {
        title: "Pharmacy payments",
        description: "Review prescription payment and fulfilment status.",
        icon: Wallet
      },
      {
        title: "Pharmacy reports",
        description: "Review dispensing and stock activity.",
        icon: FileText
      }
    ]
  },
  lab_technician: {
    title: "Laboratory dashboard",
    description: "Manage laboratory requests, investigations and results.",
    icon: FlaskConical,
    modules: [
      {
        title: "Laboratory requests",
        description: "Review authorised laboratory investigations.",
        icon: ClipboardList
      },
      {
        title: "Test processing",
        description: "Manage laboratory work and investigation status.",
        icon: FlaskConical
      },
      {
        title: "Results",
        description: "Record and submit laboratory findings for review.",
        icon: FileText
      },
      {
        title: "Specimen management",
        description: "Track specimen collection and processing.",
        icon: Package
      },
      {
        title: "Laboratory payments",
        description: "Review payment status for requested investigations.",
        icon: Wallet
      },
      {
        title: "Laboratory reports",
        description: "Review laboratory activity and documentation.",
        icon: ClipboardList
      }
    ]
  },
  receptionist: {
    title: "Reception dashboard",
    description: "Coordinate patient registration, appointments and front-desk operations.",
    icon: Users,
    modules: [
      {
        title: "Patient registration",
        description: "Register patients and maintain authorised demographic information.",
        icon: Users
      },
      {
        title: "Appointments",
        description: "Manage appointment bookings and confirmations.",
        icon: CalendarDays
      },
      {
        title: "Patient queues",
        description: "Manage check-ins and patient queue progression.",
        icon: ClipboardList
      },
      {
        title: "Payments",
        description: "Record authorised cash collections and review payment status.",
        icon: Wallet
      },
      {
        title: "Patient enquiries",
        description: "Handle front-desk enquiries and communication.",
        icon: FileText
      },
      {
        title: "Daily reports",
        description: "Review reception and appointment activity.",
        icon: Activity
      }
    ]
  },
  hospital_admin: {
    title: "Hospital administration",
    description: "Manage your hospital, staff and operational activities.",
    icon: ShieldCheck,
    modules: [
      {
        title: "Staff approvals",
        description: "Review professional registration applications and approve or reject them.",
        icon: Users
      },
      {
        title: "Hospital departments",
        description: "Manage departments, services and hospital configuration.",
        icon: Settings
      },
      {
        title: "Hospital staff",
        description: "Manage authorised hospital staff and role assignments.",
        icon: Users
      },
      {
        title: "Appointments overview",
        description: "Monitor hospital appointment operations.",
        icon: CalendarDays
      },
      {
        title: "Financial reports",
        description: "Review hospital payments and financial reports.",
        icon: Wallet
      },
      {
        title: "Hospital reports",
        description: "Review hospital operations and performance.",
        icon: FileText
      }
    ]
  },
  platform_admin: {
    title: "Platform administration",
    description: "Manage the Afya Smart platform and participating hospitals.",
    icon: ShieldCheck,
    modules: [
      {
        title: "Hospital management",
        description: "Onboard and manage participating hospitals.",
        icon: HeartPulse
      },
      {
        title: "Platform administrators",
        description: "Manage authorised platform-level administrators.",
        icon: ShieldCheck
      },
      {
        title: "Platform users",
        description: "Review platform accounts and access status.",
        icon: Users
      },
      {
        title: "Platform analytics",
        description: "Review aggregated platform-level operational information.",
        icon: Activity
      },
      {
        title: "Audit logs",
        description: "Review security events and administrative activity.",
        icon: ClipboardList
      },
      {
        title: "Platform settings",
        description: "Manage platform-wide configuration.",
        icon: Settings
      }
    ]
  }
};

export default function RoleDashboard() {
  const { role: requestedRole } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const role = getPrimaryRole(user);
  const config = dashboardConfig[role];

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  if (!config || role !== requestedRole) {
    return null;
  }

  const DashboardIcon = config.icon;

  const userName =
    user.full_name ||
    user.fullName ||
    user.name ||
    [user.first_name, user.last_name].filter(Boolean).join(" ") ||
    "Afya Smart user";

  const hospitalName =
    user.hospital?.name ||
    user.hospital_name ||
    user.hospitalName ||
    user.active_membership?.hospital_name ||
    "Assigned hospital";

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <a href="/" className="dashboard-brand">
          <span className="dashboard-brand-icon">
            <Activity size={22} />
          </span>
          <span>Afya Smart</span>
        </a>

        <div className="dashboard-sidebar-label">WORKSPACE</div>

        <div className="dashboard-sidebar-link active">
          <DashboardIcon size={19} />
          <span>Overview</span>
        </div>

        <div className="dashboard-sidebar-bottom">
          <div className="dashboard-user">
            <div className="dashboard-avatar">
              {userName.charAt(0).toUpperCase()}
            </div>

            <div className="dashboard-user-details">
              <strong>{userName}</strong>
              <span>{config.title}</span>
            </div>
          </div>

          <button
            type="button"
            className="dashboard-logout"
            onClick={handleLogout}
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <span className="dashboard-topbar-label">AFYA SMART WORKSPACE</span>
            <p>{hospitalName}</p>
          </div>

          <div className="dashboard-secure-label">
            <ShieldCheck size={17} />
            Secure workspace
          </div>
        </header>

        <section className="dashboard-welcome">
          <div>
            <span className="dashboard-eyebrow">YOUR WORKSPACE</span>
            <h1>{config.title}</h1>
            <p>{config.description}</p>
          </div>

          <div className="dashboard-welcome-icon">
            <DashboardIcon size={34} />
          </div>
        </section>

        <section className="dashboard-module-section">
          <div className="dashboard-section-heading">
            <div>
              <span className="dashboard-eyebrow">YOUR TOOLS</span>
              <h2>Workspace modules</h2>
            </div>
            <span className="dashboard-module-count">
              {config.modules.length} modules
            </span>
          </div>

          <div className="dashboard-module-grid">
            {config.modules.map((module) => {
              const Icon = module.icon;

              return (
                <article className="dashboard-module-card" key={module.title}>
                  <div className="dashboard-module-icon">
                    <Icon size={23} />
                  </div>

                  <h3>{module.title}</h3>
                  <p>{module.description}</p>

                  <div className="dashboard-module-footer">
                    <span>Module entry point</span>
                    <ArrowRight size={17} />
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="dashboard-footer">
          <span>© {new Date().getFullYear()} Afya Smart</span>
          <span>Healthcare, thoughtfully connected.</span>
        </footer>
      </main>
    </div>
  );
}
