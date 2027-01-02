
import { useCallback, useEffect, useState } from "react";
import {
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useLocation,
  Link
} from "react-router-dom";

import {
  Activity,
  BrainCircuit,
  Building2,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Shield,
  Users,
  X,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock3,
  Phone,
  User,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ArrowRight
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";

import "./dashboard.css";
import "./modules/modules.css";

import {
  AppointmentsModule,
  PatientsModule,
  MedicalRecordsModule
} from "./modules/ClinicalModules";

import {
  PrescriptionsModule,
  PharmacyModule,
  LaboratoryModule,
  BillingModule
} from "./modules/OperationsModules";

import {
  HospitalAdministrationModule
} from "./modules/AdministrationModules";

import PlatformAdminModule from "./modules/PlatformAdminModule";
import HospitalRegistration from "./HospitalRegistration";
import SubscriptionWorkspace from "../pages/SubscriptionWorkspace";
import MentalWellnessPage from "../pages/MindWorkspace";
import WorkspaceMetrics from "./WorkspaceMetrics";

/* =========================================================
   SHARED HELPERS
   ========================================================= */

const panelStyle = {
  background: "#ffffff",
  border: "1px solid #e5eaf0",
  borderRadius: "20px",
  boxShadow: "var(--medical-shadow)",
  padding: "24px"
};

const buttonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  padding: "10px 15px",
  borderRadius: "9px",
  border: "1px solid #dce3eb",
  background: "#ffffff",
  color: "#243447",
  fontWeight: 600,
  cursor: "pointer",
  fontSize: "13px"
};

const primaryButtonStyle = {
  ...buttonStyle,
  background: "#1264a3",
  color: "#ffffff",
  borderColor: "#1264a3"
};

const dangerButtonStyle = {
  ...buttonStyle,
  background: "#fff5f5",
  color: "#b42318",
  borderColor: "#f3c5c2"
};

const inputStyle = {
  width: "100%",
  padding: "11px 12px",
  border: "1px solid #dce3eb",
  borderRadius: "9px",
  fontSize: "14px",
  color: "#243447",
  background: "#ffffff",
  boxSizing: "border-box"
};

function extractRequests(response) {
  if (Array.isArray(response)) {
    return response;
  }

  if (Array.isArray(response?.data)) {
    return response.data;
  }

  if (Array.isArray(response?.requests)) {
    return response.requests;
  }

  if (Array.isArray(response?.data?.requests)) {
    return response.data.requests;
  }

  return [];
}

function getProfile(request) {
  return (
    request?.profile ||
    request?.patient_profile ||
    request?.user ||
    {}
  );
}

function formatDate(value) {
  if (!value) return "Not provided";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-KE", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function getFullName(profile) {
  return (
    profile?.full_name ||
    profile?.name ||
    [profile?.first_name, profile?.last_name]
      .filter(Boolean)
      .join(" ") ||
    profile?.email ||
    "Patient"
  );
}

function getEmergencyContacts(request) {
  const contacts = request?.emergency_contacts;

  return Array.isArray(contacts) ? contacts : [];
}

/* =========================================================
   ROLE-BASED NAVIGATION
   ========================================================= */

const navigationByRole = {
  patient: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Hospital Registration", path: "hospital-registration", icon: Building2 },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Medical records", path: "records", icon: FileText },
    { label: "Prescriptions", path: "prescriptions", icon: ClipboardList },
    { label: "Billing", path: "billing", icon: CreditCard }
  ],

  doctor: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    { label: "Medical records", path: "records", icon: FileText },
    { label: "Prescriptions", path: "prescriptions", icon: ClipboardList },
    { label: "Laboratory", path: "laboratory", icon: Activity }
  ],

  nurse: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    { label: "Medical records", path: "records", icon: FileText },
    { label: "Laboratory", path: "laboratory", icon: Activity }
  ],

  receptionist: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    { label: "Billing", path: "billing", icon: CreditCard }
  ],

  pharmacist: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Prescriptions", path: "prescriptions", icon: ClipboardList },
    { label: "Pharmacy", path: "pharmacy", icon: Pill }
  ],

  lab_technician: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Laboratory", path: "laboratory", icon: Activity },
    { label: "Patients", path: "patients", icon: Users }
  ],

  hospital_admin: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Appointments", path: "appointments", icon: CalendarDays },
    { label: "Patients", path: "patients", icon: Users },
    {
      label: "Patient Registration Requests",
      path: "patient-registration-requests",
      icon: ClipboardCheck
    },
    { label: "Medical records", path: "records", icon: FileText },
    { label: "Prescriptions", path: "prescriptions", icon: ClipboardList },
    { label: "Pharmacy", path: "pharmacy", icon: Pill },
    { label: "Laboratory", path: "laboratory", icon: Activity },
    { label: "Billing", path: "billing", icon: CreditCard },
    { label: "Administration", path: "administration", icon: Shield },
    { label: "Subscriptions", path: "subscriptions", icon: CreditCard }
  ],

  platform_admin: [
    { label: "Overview", path: "", icon: LayoutDashboard },
    { label: "Hospitals", path: "hospitals", icon: Activity },
    { label: "Subscriptions", path: "subscriptions", icon: CreditCard }
  ]
};

/* =========================================================
   DASHBOARD OVERVIEW
   ========================================================= */

function DashboardOverview({ role, user, membership }) {
  const roleNames = {
    patient: "Patient",
    doctor: "Doctor",
    nurse: "Nurse",
    receptionist: "Receptionist",
    pharmacist: "Pharmacist",
    lab_technician: "Laboratory technician",
    hospital_admin: "Hospital administrator",
    platform_admin: "Platform administrator"
  };

  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    (role === "platform_admin"
      ? "Platform workspace"
      : "Afya Smart");

  const displayName =
    user?.full_name ||
    user?.name ||
    user?.email ||
    "User";

  return (
    <section className="module-page">
      <div className="dashboard-page-heading">
        <div>
          <h1>Welcome, {displayName}</h1>
          <p>
            Your {roleNames[role] || "Afya Smart"} workspace is ready.
          </p>
        </div>
      </div>

      <div className="premium-hero">
        <div>
          <span className="premium-kicker">{roleNames[role] || "Member"} workspace</span>
          <h2>Care, connected.</h2>
          <p>{hospitalName} · Your assigned healthcare tools, in one place.</p>
        </div>
        <div className="premium-hero-icon"><Activity size={34} aria-hidden="true" /></div>
      </div>
      {role === "patient" && !membership && (
        <div className="module-panel"><h2>Connect to your hospital</h2><p>Register with a hospital to access your hospital-specific healthcare services.</p><Link className="primary-button" to="/dashboard/hospital-registration">Hospital registration</Link></div>
      )}
      <WorkspaceMetrics key={`${role}:${membership?.hospital_id || membership?.hospital?.id || membership?.hospital?.hospital_id || ""}`} role={role} hospitalId={membership?.hospital_id || membership?.hospital?.id || membership?.hospital?.hospital_id} />
      <div className="premium-section-heading"><div><h2>Your workspace</h2><p>Open the tools available to your account.</p></div></div>
      <div className="premium-grid">
        {[...(navigationByRole[role] || []).filter(item => item.path), {label: "Afya Mind", path: "mind", icon: BrainCircuit}].map(item => {
          const Icon = item.icon;
          return <Link key={item.path} className="premium-tile" to={`/dashboard/${item.path}`}>
            <div className="premium-tile-top"><span className="premium-icon"><Icon size={22} aria-hidden="true" /></span><ArrowRight size={18} aria-hidden="true" /></div>
            <strong>{item.label}</strong><small>Open workspace</small>
          </Link>;
        })}
      </div>
    </section>
  );
}

/* =========================================================
   PATIENT REGISTRATION REQUEST CARD
   ========================================================= */

function RegistrationRequestCard({
  request,
  onApprove,
  onReject,
  processing
}) {
  const [expanded, setExpanded] = useState(false);
  const [showRejectionForm, setShowRejectionForm] =
    useState(false);
  const [rejectionReason, setRejectionReason] =
    useState("");
  const [patientNumber, setPatientNumber] =
    useState("");

  const profile = getProfile(request);
  const contacts = getEmergencyContacts(request);

  const name = getFullName(profile);

  const requestId = request?.id;

  const isBeingProcessed =
    Boolean(request?.review_in_progress) ||
    Boolean(request?.reviewed_at && request?.status === "pending");

  const handleApprove = () => {
    onApprove(requestId, patientNumber.trim());
  };

  const handleReject = () => {
    if (!rejectionReason.trim()) {
      return;
    }

    onReject(requestId, rejectionReason.trim());
  };

  return (
    <article
      style={{
        ...panelStyle,
        marginBottom: "16px",
        opacity: processing ? 0.75 : 1
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "14px"
        }}
      >
        <div style={{ display: "flex", gap: "12px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "12px",
              background: "#eaf3fb",
              color: "#1264a3",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0
            }}
          >
            <User size={21} />
          </div>

          <div>
            <h3 style={{ margin: "0 0 5px", fontSize: "16px" }}>
              {name}
            </h3>

            <p style={{ margin: "0 0 4px", color: "#64748b", fontSize: "13px" }}>
              {profile?.email || "No email provided"}
            </p>

            <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
              {profile?.phone || profile?.phone_number || "No phone provided"}
            </p>
          </div>
        </div>

        <div style={{ textAlign: "right" }}>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "5px",
              padding: "6px 10px",
              borderRadius: "20px",
              background: "#fff7e6",
              color: "#946200",
              fontSize: "12px",
              fontWeight: 700
            }}
          >
            <Clock3 size={13} />
            Pending
          </span>

          <p style={{ fontSize: "12px", color: "#64748b", margin: "8px 0 0" }}>
            Submitted {formatDate(request?.created_at)}
          </p>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: "10px",
          flexWrap: "wrap",
          marginTop: "18px"
        }}
      >
        <button
          type="button"
          style={buttonStyle}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {expanded ? "Hide details" : "View patient details"}
        </button>

        <button
          type="button"
          style={primaryButtonStyle}
          disabled={processing || isBeingProcessed}
          onClick={handleApprove}
        >
          <CheckCircle2 size={16} />
          Approve and create patient
        </button>

        <button
          type="button"
          style={dangerButtonStyle}
          disabled={processing || isBeingProcessed}
          onClick={() => setShowRejectionForm((value) => !value)}
        >
          <XCircle size={16} />
          Reject request
        </button>
      </div>

      {isBeingProcessed && (
        <p style={{ color: "#946200", fontSize: "13px", marginTop: "12px" }}>
          This request is marked as being processed. Another review may
          already be underway.
        </p>
      )}

      {expanded && (
        <div
          style={{
            marginTop: "20px",
            paddingTop: "18px",
            borderTop: "1px solid #e8edf2"
          }}
        >
          <h4 style={{ margin: "0 0 12px" }}>
            Patient information
          </h4>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "14px"
            }}
          >
            <div>
              <span style={{ color: "#64748b", fontSize: "12px" }}>
                Full name
              </span>
              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                {name}
              </p>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "12px" }}>
                Email
              </span>
              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                {profile?.email || "Not provided"}
              </p>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "12px" }}>
                Phone
              </span>
              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                {profile?.phone || profile?.phone_number || "Not provided"}
              </p>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "12px" }}>
                Date of birth
              </span>
              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                {profile?.date_of_birth || "Not provided"}
              </p>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "12px" }}>
                Gender
              </span>
              <p style={{ margin: "5px 0", fontWeight: 600 }}>
                {profile?.gender || "Not provided"}
              </p>
            </div>

            <div>
              <span style={{ color: "#64748b", fontSize: "12px" }}>
                Request ID
              </span>
              <p style={{ margin: "5px 0", fontSize: "12px", overflowWrap: "anywhere" }}>
                {requestId}
              </p>
            </div>
          </div>

          <h4 style={{ margin: "22px 0 12px" }}>
            Emergency contacts ({contacts.length}/3)
          </h4>

          {contacts.length === 0 ? (
            <p style={{ color: "#b42318", fontSize: "13px" }}>
              No emergency contacts were returned by the server.
            </p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                gap: "12px"
              }}
            >
              {contacts.map((contact, index) => (
                <div
                  key={contact?.id || contact?.priority || index}
                  style={{
                    padding: "13px",
                    border: "1px solid #e5eaf0",
                    borderRadius: "10px"
                  }}
                >
                  <strong style={{ fontSize: "13px" }}>
                    Contact {contact?.priority || index + 1}
                  </strong>

                  <p style={{ margin: "9px 0 5px", fontWeight: 600 }}>
                    {contact?.name || "Name not provided"}
                  </p>

                  <p style={{ margin: "4px 0", color: "#64748b", fontSize: "13px" }}>
                    {contact?.relationship || "Relationship not provided"}
                  </p>

                  <p
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      margin: "7px 0 0",
                      fontSize: "13px"
                    }}
                  >
                    <Phone size={14} />
                    {contact?.phone || "Phone not provided"}
                  </p>
                </div>
              ))}
            </div>
          )}

          <h4 style={{ margin: "22px 0 8px" }}>
            Additional notes
          </h4>

          <p style={{ color: "#475569", fontSize: "13px", whiteSpace: "pre-wrap" }}>
            {request?.notes || "No additional notes provided."}
          </p>
        </div>
      )}

      {!showRejectionForm && (
        <div style={{ marginTop: "16px" }}>
          <label
            htmlFor={`patient-number-${requestId}`}
            style={{
              display: "block",
              fontSize: "13px",
              fontWeight: 600,
              marginBottom: "7px"
            }}
          >
            Patient number (optional)
          </label>

          <input
            id={`patient-number-${requestId}`}
            type="text"
            style={{ ...inputStyle, maxWidth: "320px" }}
            placeholder="Leave blank for automatic generation"
            value={patientNumber}
            onChange={(event) => setPatientNumber(event.target.value)}
            disabled={processing || isBeingProcessed}
          />

          <p style={{ color: "#64748b", fontSize: "12px", margin: "6px 0 0" }}>
            If left blank, the backend will generate the patient number.
          </p>
        </div>
      )}

      {showRejectionForm && (
        <div
          style={{
            marginTop: "18px",
            padding: "16px",
            background: "#fff8f7",
            border: "1px solid #f3d2cf",
            borderRadius: "10px"
          }}
        >
          <label
            htmlFor={`rejection-${requestId}`}
            style={{
              display: "block",
              fontWeight: 700,
              fontSize: "13px",
              marginBottom: "8px"
            }}
          >
            Reason for rejection *
          </label>

          <textarea
            id={`rejection-${requestId}`}
            value={rejectionReason}
            onChange={(event) => setRejectionReason(event.target.value)}
            rows={3}
            maxLength={1000}
            placeholder="Explain why this registration request cannot be approved..."
            style={{
              ...inputStyle,
              resize: "vertical",
              fontFamily: "inherit"
            }}
            disabled={processing}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "10px",
              marginTop: "12px"
            }}
          >
            <span style={{ fontSize: "12px", color: "#64748b" }}>
              The patient will be able to see this reason.
            </span>

            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                style={buttonStyle}
                onClick={() => {
                  setShowRejectionForm(false);
                  setRejectionReason("");
                }}
                disabled={processing}
              >
                Cancel
              </button>

              <button
                type="button"
                style={dangerButtonStyle}
                onClick={handleReject}
                disabled={processing || !rejectionReason.trim()}
              >
                <XCircle size={15} />
                Confirm rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

/* =========================================================
   PATIENT REGISTRATION REQUESTS
   ========================================================= */

function PatientRegistrationRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadRequests = useCallback(async (manual = false) => {
    if (manual) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await apiRequest(
        "/api/patient-registration/pending"
      );

      setRequests(extractRequests(response));
    } catch (requestError) {
      console.error(
        "Unable to load patient registration requests:",
        requestError
      );

      setError(
        requestError.message ||
        "Unable to load patient registration requests."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const approveRequest = async (requestId, patientNumber) => {
    if (!requestId || processingId) return;

    const confirmed = window.confirm(
      "Approve this registration request and create the patient's hospital record?"
    );

    if (!confirmed) return;

    setProcessingId(requestId);
    setError("");
    setNotice("");

    try {
      const payload = {
        decision: "approved"
      };

      if (patientNumber) {
        payload.patient_number = patientNumber;
      }

      const response = await apiRequest(
        `/api/patient-registration/requests/${requestId}/review`,
        {
          method: "PATCH",
          body: JSON.stringify(payload)
        }
      );

      const result = response?.data || response;
      const createdPatient =
        result?.patient ||
        result?.data?.patient ||
        null;

      const generatedNumber =
        result?.patient_number ||
        createdPatient?.patient_number ||
        null;

      setNotice(
        generatedNumber
          ? `Registration approved. Patient number: ${generatedNumber}`
          : "Registration approved and patient record created."
      );

      await loadRequests(true);
    } catch (requestError) {
      console.error("Patient registration approval failed:", requestError);

      setError(
        requestError.message ||
        "Unable to approve this registration request."
      );
    } finally {
      setProcessingId(null);
    }
  };

  const rejectRequest = async (requestId, rejectionReason) => {
    if (!requestId || !rejectionReason?.trim() || processingId) {
      return;
    }

    const confirmed = window.confirm(
      "Reject this patient registration request? The patient will be able to see the reason."
    );

    if (!confirmed) return;

    setProcessingId(requestId);
    setError("");
    setNotice("");

    try {
      await apiRequest(
        `/api/patient-registration/requests/${requestId}/review`,
        {
          method: "PATCH",
          body: JSON.stringify({
            decision: "rejected",
            rejection_reason: rejectionReason.trim()
          })
        }
      );

      setNotice("Registration request rejected. The rejection reason has been saved.");
      await loadRequests(true);
    } catch (requestError) {
      console.error("Patient registration rejection failed:", requestError);

      setError(
        requestError.message ||
        "Unable to reject this registration request."
      );
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <section className="module-page">
      <div
        className="dashboard-page-heading"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "14px",
          flexWrap: "wrap"
        }}
      >
        <div>
          <h1>Patient Registration Requests</h1>
          <p>
            Review patients requesting access to this hospital.
            Approving a request creates their hospital-specific patient record.
          </p>
        </div>

        <button
          type="button"
          style={buttonStyle}
          onClick={() => loadRequests(true)}
          disabled={loading || refreshing}
        >
          <RefreshCw
            size={16}
            style={{
              animation: refreshing ? "spin 1s linear infinite" : "none"
            }}
          />
          {refreshing ? "Refreshing..." : "Refresh requests"}
        </button>
      </div>

      {notice && (
        <div
          role="status"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "13px 15px",
            borderRadius: "10px",
            background: "#ecfdf3",
            border: "1px solid #b7e4c7",
            color: "#167344",
            marginBottom: "16px",
            fontSize: "13px"
          }}
        >
          <CheckCircle2 size={18} />
          {notice}
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss message"
            style={{
              marginLeft: "auto",
              border: 0,
              background: "transparent",
              cursor: "pointer",
              color: "inherit"
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "10px",
            padding: "13px 15px",
            borderRadius: "10px",
            background: "#fff5f5",
            border: "1px solid #f3c5c2",
            color: "#b42318",
            marginBottom: "16px",
            fontSize: "13px"
          }}
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div
        style={{
          ...panelStyle,
          display: "flex",
          alignItems: "center",
          gap: "14px",
          marginBottom: "18px"
        }}
      >
        <div
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "12px",
            background: "#eaf3fb",
            color: "#1264a3",
            display: "flex",
            alignItems: "center",
            justifyContent: "center"
          }}
        >
          <ClipboardCheck size={22} />
        </div>

        <div>
          <strong style={{ fontSize: "21px" }}>
            {loading ? "..." : requests.length}
          </strong>
          <p style={{ margin: "3px 0 0", color: "#64748b", fontSize: "13px" }}>
            Pending registration requests
          </p>
        </div>
      </div>

      {loading ? (
        <div style={{ ...panelStyle, textAlign: "center", padding: "40px 20px" }}>
          <RefreshCw
            size={25}
            style={{
              color: "#1264a3",
              animation: "spin 1s linear infinite"
            }}
          />
          <p style={{ color: "#64748b", marginBottom: 0 }}>
            Loading registration requests...
          </p>
        </div>
      ) : requests.length === 0 ? (
        <div
          style={{
            ...panelStyle,
            textAlign: "center",
            padding: "45px 20px"
          }}
        >
          <CheckCircle2
            size={34}
            style={{ color: "#16a36a", marginBottom: "12px" }}
          />

          <h3 style={{ margin: "0 0 8px" }}>
            No pending registration requests
          </h3>

          <p style={{ color: "#64748b", fontSize: "13px", margin: 0 }}>
            New patient requests will appear here when patients apply
            to join this hospital.
          </p>
        </div>
      ) : (
        requests.map((request) => (
          <RegistrationRequestCard
            key={request.id}
            request={request}
            onApprove={approveRequest}
            onReject={rejectRequest}
            processing={processingId === request.id}
          />
        ))
      )}

      <style>
        {`
          @keyframes spin {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
          }
        `}
      </style>
    </section>
  );
}

/* =========================================================
   MAIN DASHBOARD
   ========================================================= */

export default function DashboardPage() {
  const {
    user,
    role,
    membership,
    logout
  } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] =
    useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const baseNavigation =
    navigationByRole[role] || [
      {
        label: "Overview",
        path: "",
        icon: LayoutDashboard
      }
    ];

  const navigation = [
    ...baseNavigation.slice(0, 1),
    { label: "Afya Mind", path: "mind", icon: BrainCircuit },
    ...baseNavigation.slice(1)
  ];

  const hospitalName =
    membership?.hospital?.name ||
    membership?.hospital_name ||
    (role === "platform_admin"
      ? "Platform workspace"
      : "Afya Smart");

  const displayName =
    user?.full_name ||
    user?.name ||
    user?.email ||
    "User";

  const avatarLetter =
    displayName.charAt(0).toUpperCase();

  const closeMenu = () => {
    setMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    closeMenu();

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  return (
    <div className="dashboard-shell">
      {mobileMenuOpen && (
        <button
          type="button"
          className="dashboard-overlay"
          aria-label="Close navigation"
          onClick={closeMenu}
        />
      )}

      <aside
        className={`dashboard-sidebar ${
          mobileMenuOpen ? "sidebar-open" : ""
        }`}
      >
        <div className="dashboard-brand">
          <div className="brand-mark">A+</div>

          <div>
            <strong>Afya Smart</strong>
            <span>Healthcare platform</span>
          </div>

          <button
            type="button"
            className="mobile-menu-close"
            aria-label="Close menu"
            onClick={closeMenu}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-hospital">
          <span>WORKSPACE</span>
          <strong>{hospitalName}</strong>
        </div>

        <nav
          className="dashboard-nav"
          aria-label="Dashboard navigation"
        >
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={
                  item.path
                    ? `/dashboard/${item.path}`
                    : "/dashboard"
                }
                end={!item.path}
                className={({ isActive }) =>
                  `dashboard-nav-link ${
                    isActive ? "active" : ""
                  }`
                }
                onClick={closeMenu}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="topbar-avatar">
              {avatarLetter}
            </div>

            <div>
              <strong>{displayName}</strong>
              <span>
                {role?.replaceAll("_", " ") || "Member"}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
          >
            <LogOut size={17} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="topbar-heading">
            <button
              type="button"
              className="mobile-menu-button"
              aria-label="Open navigation"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu size={21} />
            </button>

            <div>
              <span>Afya Smart / {navigation.find(item => location.pathname === `/dashboard/${item.path}`)?.label || "Workspace"}</span>
              <strong>{hospitalName}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div
              className="topbar-avatar"
              title={displayName}
              aria-label={`Signed in as ${displayName}`}
            >
              {avatarLetter}
            </div>
          </div>
        </header>

        <div className="dashboard-content">
          <div className="premium-route" key={location.pathname}>
          <Routes>
            <Route
              index
              element={
                <DashboardOverview
                  role={role}
                  user={user}
                  membership={membership}
                />
              }
            />

            <Route
              path="hospital-registration"
              element={
                role === "patient" ? (
                  <HospitalRegistration />
                ) : (
                  <Navigate to="/dashboard" replace />
                )
              }
            />

            <Route
              path="mind"
              element={<MentalWellnessPage user={user} />}
            />

            <Route
              path="appointments"
              element={<AppointmentsModule />}
            />

            <Route
              path="patients"
              element={<PatientsModule />}
            />

            <Route
              path="records"
              element={<MedicalRecordsModule />}
            />

            <Route
              path="prescriptions"
              element={<PrescriptionsModule />}
            />

            <Route
              path="pharmacy"
              element={<PharmacyModule />}
            />

            <Route
              path="laboratory"
              element={<LaboratoryModule />}
            />

            <Route
              path="billing"
              element={<BillingModule />}
            />

            <Route
              path="patient-registration-requests"
              element={
                role === "hospital_admin" ? (
                  <PatientRegistrationRequestsPage />
                ) : (
                  <Navigate to="/unauthorized" replace />
                )
              }
            />

            <Route
              path="administration"
              element={
                role === "hospital_admin" ? (
                  <HospitalAdministrationModule />
                ) : (
                  <Navigate to="/unauthorized" replace />
                )
              }
            />

            <Route path="subscriptions" element={role === "hospital_admin" || role === "platform_admin" ? <SubscriptionWorkspace key={`${role}:${membership?.hospital_id || membership?.hospital?.id || ""}`} platform={role === "platform_admin"} hospitalId={membership?.hospital_id || membership?.hospital?.id || membership?.hospital?.hospital_id} /> : <Navigate to="/unauthorized" replace />} />
            <Route
              path="hospitals"
              element={
                role === "platform_admin" ? (
                  <PlatformAdminModule />
                ) : (
                  <Navigate to="/unauthorized" replace />
                )
              }
            />

            <Route
              path="*"
              element={
                <Navigate to="/dashboard" replace />
              }
            />
          </Routes>
          </div>
        </div>
      </main>
    </div>
  );
}
