
import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, UserRound, CheckCircle2 } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";

const initialForm = {
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  gender: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  preferredLanguage: "en",
  needsLargerText: false,
  termsAccepted: false
};

export default function PatientRegistration() {
  const { registerPatient, isLoading } = useAuth();

  const [form, setForm] = useState(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [registrationSuccess, setRegistrationSuccess] = useState(false);

  function updateField(event) {
    const { name, value, type, checked } = event.target;

    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value
    }));

    setValidationError("");
    setRequestError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setValidationError("");
    setRequestError("");
    setRegistrationSuccess(false);

    if (
      !form.firstName.trim() ||
      !form.lastName.trim() ||
      !form.dateOfBirth ||
      !form.gender ||
      !form.email.trim() ||
      !form.phone.trim() ||
      !form.password
    ) {
      setValidationError("Complete all required fields.");
      return;
    }

    const birthDate = new Date(`${form.dateOfBirth}T00:00:00`);

    if (
      Number.isNaN(birthDate.getTime()) ||
      birthDate > new Date()
    ) {
      setValidationError("Enter a valid date of birth.");
      return;
    }

    if (form.password.length < 8) {
      setValidationError("Your password must contain at least 8 characters.");
      return;
    }

    if (form.password !== form.confirmPassword) {
      setValidationError("Your passwords do not match.");
      return;
    }

    if (!form.termsAccepted) {
      setValidationError("Please accept the terms and privacy notice.");
      return;
    }

    const age = calculateAge(form.dateOfBirth);

    const patientData = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      dateOfBirth: form.dateOfBirth,
      gender: form.gender,
      email: form.email.trim().toLowerCase(),
      phone: form.phone.trim(),
      password: form.password,
      preferredLanguage: form.preferredLanguage,
      needsLargerText: form.needsLargerText || age >= 65,
      termsAccepted: form.termsAccepted
    };

    try {
      setSubmitting(true);

      await registerPatient(patientData);

      setRegistrationSuccess(true);
      setForm(initialForm);
    } catch (error) {
      setRequestError(
        error.message || "Unable to create your account. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isFormLoading = submitting || isLoading;

  return (
    <AuthLayout
      eyebrow="PATIENT REGISTRATION"
      title="Create your patient account"
      description="Set up your account to manage appointments and your healthcare information."
      panelTitle="Your health information. Your care. Your control."
    >
      {registrationSuccess ? (
        <div className="auth-success" role="status">
          <CheckCircle2 size={38} />

          <h2>Registration submitted successfully</h2>

          <p>
            Your patient registration has been received. You can continue
            to the sign-in page when your account is ready.
          </p>

          <Link to="/login" className="button button-primary auth-submit">
            Continue to sign in
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-section-heading">
            <UserRound size={18} />
            <span>Personal information</span>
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

          <div className="auth-form-grid">
            <FormField
              label="Date of birth"
              name="dateOfBirth"
              type="date"
              value={form.dateOfBirth}
              onChange={updateField}
              max={new Date().toLocaleDateString("en-CA")}
              required
            />

            <FormField
              label="Gender"
              name="gender"
              type="select"
              value={form.gender}
              onChange={updateField}
              placeholder="Select gender"
              options={[
                { value: "female", label: "Female" },
                { value: "male", label: "Male" },
                { value: "other", label: "Other" },
                {
                  value: "prefer_not_to_say",
                  label: "Prefer not to say"
                }
              ]}
              required
            />
          </div>

          <div className="auth-form-section-heading">
            <span>Contact information</span>
          </div>

          <FormField
            label="Email address"
            name="email"
            type="email"
            value={form.email}
            onChange={updateField}
            placeholder="you@example.com"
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
            hint="Use a number where we can reach you."
            required
          />

          <div className="auth-form-section-heading">
            <span>Account security</span>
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

          <FormField
            label="Confirm password"
            name="confirmPassword"
            type="password"
            value={form.confirmPassword}
            onChange={updateField}
            placeholder="Enter your password again"
            autoComplete="new-password"
            required
          />

          <FormField
            label="Preferred language"
            name="preferredLanguage"
            type="select"
            value={form.preferredLanguage}
            onChange={updateField}
            options={[
              { value: "en", label: "English" },
              { value: "sw", label: "Kiswahili" }
            ]}
          />

          <label className="auth-checkbox">
            <input
              type="checkbox"
              name="needsLargerText"
              checked={form.needsLargerText}
              onChange={updateField}
            />
            <span>
              I prefer larger text for easier reading.
            </span>
          </label>

          <label className="auth-checkbox">
            <input
              type="checkbox"
              name="termsAccepted"
              checked={form.termsAccepted}
              onChange={updateField}
            />
            <span>
              I agree to the terms of service and acknowledge the privacy notice.
            </span>
          </label>

          {(validationError || requestError) && (
            <p className="auth-error" role="alert">
              {validationError || requestError}
            </p>
          )}

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={isFormLoading}
          >
            {isFormLoading ? "Creating account..." : "Create patient account"}
          </button>

          <p className="auth-switch">
            Already registered? <Link to="/login">Sign in</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

function calculateAge(dateOfBirth) {
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  const today = new Date();

  let age = today.getFullYear() - birthDate.getFullYear();

  if (
    today.getMonth() < birthDate.getMonth() ||
    (
      today.getMonth() === birthDate.getMonth() &&
      today.getDate() < birthDate.getDate()
    )
  ) {
    age--;
  }

  return age;
}
