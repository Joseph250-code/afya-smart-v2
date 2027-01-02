import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, CalendarDays, CreditCard, Users, Stethoscope, Building2, RefreshCw } from "lucide-react";
import { apiRequest } from "../services/api";

const appointments = { label: "Appointments", path: "appointments", endpoint: "/api/appointments?limit=50", key: "appointments", icon: CalendarDays, cap: 50 };
const patients = { label: "Patients", path: "patients", endpoint: "/api/patients?limit=50", key: "patients", icon: Users, cap: 50 };
const invoices = { label: "Invoices", path: "billing", endpoint: "/api/billing/invoices?limit=100", key: "invoices", icon: CreditCard, cap: 100 };
const byRole = {
  hospital_admin: [patients, appointments, invoices, { label: "Staff", path: "administration", endpoint: "/api/admin/staff", key: "staff", icon: Users }, { label: "Doctors", path: "administration", endpoint: "/api/staff/doctors", key: "doctors", icon: Stethoscope }],
  doctor: [appointments, patients], nurse: [appointments, patients], receptionist: [appointments, patients, invoices],
  platform_admin: [{ label: "Hospitals", path: "hospitals", endpoint: "/api/platform/hospitals", key: "hospitals", icon: Building2 }]
};
function rowsFrom(response, key) {
  for (const candidate of [response, response?.[key], response?.data, response?.data?.[key], response?.items, response?.data?.items]) {
    if (Array.isArray(candidate)) return candidate;
  }
  throw new Error("Unexpected response format");
}
export default function WorkspaceMetrics({ role, hospitalId }) {
  const metrics = byRole[role] || [];
  const [state, setState] = useState({});
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setState({});
    if (role !== "platform_admin" && !hospitalId) return () => { active = false; };
    metrics.forEach(async metric => {
      try {
        const response = await apiRequest(metric.endpoint, { hospitalId });
        const rows = rowsFrom(response, metric.key);
        if (active) setState(previous => ({ ...previous, [metric.key]: { count: rows.length } }));
      } catch {
        if (active) setState(previous => ({ ...previous, [metric.key]: { error: true } }));
      }
    });
    return () => { active = false; };
  }, [role, hospitalId, revision]);
  if (!metrics.length || (role !== "platform_admin" && !hospitalId)) return null;
  return <section aria-label="Workspace statistics">
    <div className="premium-section-heading"><div><h2>Workspace statistics</h2><p>Records returned by your existing hospital services.</p></div><button type="button" className="secondary-button" onClick={() => setRevision(value => value + 1)}><RefreshCw size={15} /> Refresh</button></div>
    <div className="premium-grid">{metrics.map(metric => {
      const Icon = metric.icon || Activity;
      const result = state[metric.key];
      return <Link className="premium-tile" key={metric.key} to={`/dashboard/${metric.path}`}>
        <div className="premium-tile-top"><span className="premium-icon"><Icon size={21} aria-hidden="true" /></span><ArrowRight size={17} aria-hidden="true" /></div>
        <small>{metric.label}</small><strong className="premium-number">{!result ? "…" : result.error ? "—" : `${result.count}${metric.cap && result.count >= metric.cap ? "+" : ""}`}</strong>
        <small>{!result ? "Loading records" : result.error ? "Data unavailable" : "Records returned"}</small>
      </Link>;
    })}</div>
  </section>;
}
