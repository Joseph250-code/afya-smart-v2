
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldCheck, Clock3 } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";

const professionalRoles = [
  { value: "doctor", label: "Doctor" },
  { value: "nurse", label: "Nurse" },
  { value: "pharmacist", label: "Pharmacist" },
  { value: "lab_technician", label: "Laboratory Technician" },
  { value: "receptionist", label: "Receptionist" },
  { value: "hospital_admin", label: "Hospital Administrator" }
];

export default function StaffRegistration() {
  const navigate = useNavigate();
  const { registerStaff, isLoading } = useAuth();

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    hospitalId: "",
    requestedRole: "",
    staffNumber: "",
    professionalRegistrationNumber: "",
    department: "",
    password: "",
    confirmPassword: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));

    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const requiredFields = [
      form.firstName,
      form.lastName,
      form.email,
      form.phone,
      form.hospitalId,
      form.requestedRole,
      form.password,
      form.confirmPassword
    ];

    if (requiredFields.some((field) => !field.trim())) {
      setError("Please complete all required fields.");
      return;
    }

    if (form.password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    if (
      ["doctor", "nurse", "pharmacist", "lab_technician"].includes(
        form.requestedRole
      ) &&
      !form.professionalRegistrationNumber.trim()
    ) {
      setError(
        "Enter your professional registration number for verification."
      );
      return;
    }

    const staffData = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      hospitalId: form.hospitalId.trim(),
      requestedRole: form.requestedRole,
      staffNumber: form.staffNumber.trim() || null,
      professionalRegistrationNumber:
        form.professionalRegistrationNumber.trim() || null,
      department: form.department.trim() || null,
      password: form.password
    };

    try {
      setSubmitting(true);
      await registerStaff(staffData);
      setSuccess(true);
    } catch (requestError) {
      setError(
        requestError.message ||
          "Unable to submit your registration. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || isLoading;

  if (success) {
    return (
      <AuthLayout
        eyebrow="REGISTRATION SUBMITTED"
        title="Your application is under review"
        description="Your professional account has been submitted successfully."
        panelTitle="Verified professionals. Safer healthcare."
      >
        <div className="auth-success">
          <div className="auth-success-icon">
            <Clock3 size={34} />
          </div>

          <h2>Awaiting hospital approval</h2>

          <p>
            Your application has been received. The administrator of your
            selected hospital must review and approve your registration
            before you can access professional features.
          </p>

          <p>
            You will not receive professional dashboard access until
            approval has been completed.
          </p>

          <Link
            to="/login"
            className="button button-primary auth-submit"
          >
            Return to sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      eyebrow="HEALTHCARE PROFESSIONALS"
      title="Create your staff account"
      description="Register your professional details and request access to a hospital."
      panelTitle="Join a connected healthcare team."
      panelDescription="Afya Smart connects healthcare professionals with the tools they need to coordinate patient care."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="auth-form-heading">
          <h2>Personal information</h2>
          <p>Enter your official contact details.</p>
        </div>

        <div className="auth-form-grid">
          <FormField
            label="First name"
            name="firstName"
            value={form.firstName}
            onChange={updateField}
            placeholder="First name"
            autoComplete="given-name"
            required
          />

          <FormField
            label="Last name"
            name="lastName"
            value={form.lastName}
            onChange={updateField}
            placeholder="Last name"
            autoComplete="family-name"
            required
          />
        </div>

        <FormField
          label="Email address"
          name="email"
          type="email"
          value={form.email}
          onChange={updateField}
          placeholder="name@example.com"
          autoComplete="email"
          required
        />

        <FormField
          label="Phone number"
          name="phone"
          type="tel"
          value={form.phone}
          onChange={updateField}
          placeholder="+254 7XX XXX XXX"
          autoComplete="tel"
          required
        />

        <div className="auth-form-heading">
          <h2>Hospital and professional details</h2>
          <p>Tell us where you work and which position you are applying for.</p>
        </div>

        <FormField
          label="Hospital ID"
          name="hospitalId"
          value={form.hospitalId}
          onChange={updateField}
          placeholder="Enter your hospital's registration ID"
          required
        />

        <FormField
          label="Requested professional role"
          name="requestedRole"
          type="select"
          value={form.requestedRole}
          onChange={updateField}
          options={[
            { value: "", label: "Select your professional role" },
            ...professionalRoles
          ]}
          required
        />

        <FormField
          label="Department"
          name="department"
          value={form.department}
          onChange={updateField}
          placeholder="e.g. Outpatient, Pediatrics, Laboratory"
        />

        <FormField
          label="Staff number"
          name="staffNumber"
          value={form.staffNumber}
          onChange={updateField}
          placeholder="Enter your hospital staff number if available"
        />

        <FormField
          label="Professional registration number"
          name="professionalRegistrationNumber"
          value={form.professionalRegistrationNumber}
          onChange={updateField}
          placeholder="Enter your professional registration number"
          hint="Required for doctors, nurses, pharmacists and laboratory technicians."
        />

        <div className="auth-form-heading">
          <h2>Account security</h2>
          <p>Create a secure password for your account.</p>
        </div>

        <div className="auth-password-field">
          <FormField
            label="Password"
            name="password"
            type={showPassword ? "text" : "password"}
            value={form.password}
            onChange={updateField}
            placeholder="At least 8 characters"
            autoComplete="new-password"
            required
          />

          <button
            type="button"
            className="auth-password-toggle"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>

        <div className="auth-password-field">
          <FormField
            label="Confirm password"
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"}
            value={form.confirmPassword}
            onChange={updateField}
            placeholder="Re-enter your password"
            autoComplete="new-password"
            required
          />

          <button
            type="button"
            className="auth-password-toggle"
            onClick={() =>
              setShowConfirmPassword((value) => !value)
            }
            aria-label={
              showConfirmPassword ? "Hide password" : "Show password"
            }
          >
            {showConfirmPassword ? (
              <EyeOff size={18} />
            ) : (
              <Eye size={18} />
            )}
          </button>
        </div>

        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}

        <div className="auth-approval-notice">
          <ShieldCheck size={20} />
          <div>
            <strong>Administrator approval required</strong>
            <p>
              Your account will remain pending until the administrator
              of your selected hospital verifies your details and approves
              your application.
            </p>
          </div>
        </div>

        <button
          type="submit"
          className="button button-primary auth-submit"
          disabled={busy}
        >
          {busy ? "Submitting application..." : "Submit registration"}
        </button>

        <p className="auth-switch">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
