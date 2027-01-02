import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, CheckCircle2, Clock3 } from "lucide-react";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";
import { apiRequest } from "../services/api";

const initialForm = {
  name: "", registration_number: "", facility_type: "", county: "", town: "",
  address: "", official_email: "", phone: "", contact_person: "",
  contact_email: "", contact_phone: "", administrator_name: "", administrator_email: "", notes: ""
};

export default function HospitalApplication() {
  const [form, setForm] = useState(initialForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function updateField(event) {
    setForm(current => ({ ...current, [event.target.name]: event.target.value }));
    setError("");
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!form.name.trim() || !form.facility_type || !form.county.trim() || !form.official_email.trim() || !form.phone.trim() || !form.contact_person.trim() || !form.administrator_email.trim()) {
      setError("Complete all required hospital and contact details.");
      return;
    }
    try {
      setBusy(true);
      // Public application request. The backend must validate and keep the hospital pending until platform approval.
      await apiRequest("/api/hospitals/register", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(), registration_number: form.registration_number.trim(),
          facility_type: form.facility_type, county: form.county.trim(), town: form.town.trim(),
          address: form.address.trim(), email: form.official_email.trim().toLowerCase(),
          phone: form.phone.trim(), contact_person: form.contact_person.trim(),
          contact_email: form.contact_email.trim().toLowerCase(), contact_phone: form.contact_phone.trim(),
          administrator_name: form.administrator_name.trim(),
          administrator_email: form.administrator_email.trim().toLowerCase(), notes: form.notes.trim()
        })
      });
      setSubmitted(true);
    } catch (requestError) {
      setError(requestError.message || "We could not submit the hospital application.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout eyebrow="HOSPITAL ONBOARDING" title={submitted ? "Application received" : "Register your hospital"}
      description={submitted ? "Your hospital application has been submitted for review." : "Provide your institution's details. A platform administrator must review and approve the hospital before it becomes active."}
      panelTitle="Bring your hospital into connected care."
      panelDescription="Each approved hospital operates its own workspace, staff accounts, patient records and services with hospital-level data separation.">
      {submitted ? <div className="auth-success hospital-success" role="status">
        <CheckCircle2 size={42}/><h2>Application submitted</h2>
        <p>Your hospital is awaiting platform review. The nominated administrator should wait for approval and onboarding instructions before attempting to access hospital administration.</p>
        <Link className="button button-primary auth-submit" to="/login">Go to sign in</Link>
      </div> : <form className="auth-form" onSubmit={submit}>
        <div className="auth-form-section-heading"><Building2 size={18}/><strong>Institution details</strong></div>
        <FormField label="Hospital or facility name" name="name" value={form.name} onChange={updateField} required placeholder="e.g. Afya Medical Centre"/>
        <div className="auth-form-grid">
          <FormField label="Facility type" name="facility_type" type="select" value={form.facility_type} onChange={updateField} required options={[{value:"",label:"Select facility type"},{value:"hospital",label:"Hospital"},{value:"clinic",label:"Clinic"},{value:"medical_centre",label:"Medical centre"},{value:"specialist_centre",label:"Specialist centre"},{value:"other",label:"Other"}]}/>
          <FormField label="Registration number" name="registration_number" value={form.registration_number} onChange={updateField} placeholder="Facility registration number"/>
        </div>
        <div className="auth-form-grid">
          <FormField label="County" name="county" value={form.county} onChange={updateField} required placeholder="County"/>
          <FormField label="Town / Sub-county" name="town" value={form.town} onChange={updateField} placeholder="Town or sub-county"/>
        </div>
        <FormField label="Physical address" name="address" value={form.address} onChange={updateField} placeholder="Street, building or location"/>
        <div className="auth-form-grid">
          <FormField label="Official email" name="official_email" type="email" value={form.official_email} onChange={updateField} required placeholder="info@hospital.co.ke"/>
          <FormField label="Main phone number" name="phone" type="tel" value={form.phone} onChange={updateField} required placeholder="+254..."/>
        </div>
        <div className="auth-form-section-heading"><strong>Primary contact</strong><span>Person Afya Smart can contact</span></div>
        <FormField label="Contact person's full name" name="contact_person" value={form.contact_person} onChange={updateField} required/>
        <div className="auth-form-grid">
          <FormField label="Contact email" name="contact_email" type="email" value={form.contact_email} onChange={updateField} placeholder="contact@hospital.co.ke"/>
          <FormField label="Contact phone" name="contact_phone" type="tel" value={form.contact_phone} onChange={updateField} placeholder="+254..."/>
        </div>
        <div className="auth-form-section-heading"><strong>Nominated hospital administrator</strong><span>Account activation follows approval</span></div>
        <FormField label="Administrator's full name" name="administrator_name" value={form.administrator_name} onChange={updateField} placeholder="Full name"/>
        <FormField label="Administrator's email" name="administrator_email" type="email" value={form.administrator_email} onChange={updateField} required placeholder="admin@hospital.co.ke"/>
        <FormField label="Additional information" name="notes" type="textarea" value={form.notes} onChange={updateField} placeholder="Departments, services, number of branches or other relevant information" rows={3}/>
        <p className="auth-pending-notice">Submitting this form does not activate a hospital or grant administrator access. Platform approval is required.</p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Submitting application..." : "Submit hospital application"}</button>
        <p className="auth-switch">Registering as a patient or staff member? <Link to="/register">Choose another account type</Link></p>
      </form>}
    </AuthLayout>
  );
}
