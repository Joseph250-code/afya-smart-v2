
import { useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";

export default function PasswordRecovery({
  onSubmit,
  loading = false,
  error = ""
}) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [validationError, setValidationError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setValidationError("");

    if (!email.trim()) {
      setValidationError("Enter the email address linked to your account.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setValidationError("Enter a valid email address.");
      return;
    }

    if (!onSubmit) {
      setValidationError("Password recovery is not connected yet.");
      return;
    }

    try {
      await onSubmit(email.trim().toLowerCase());
      setSubmitted(true);
    } catch {
      setValidationError(
        "We could not process your request. Please try again."
      );
    }
  }

  return (
    <AuthLayout
      eyebrow="ACCOUNT RECOVERY"
      title="Reset your password"
      description="We'll help you regain access to your Afya Smart account."
      panelTitle="Your account access matters."
      panelDescription="Use the email address associated with your account to begin the password recovery process."
    >
      {submitted ? (
        <div className="auth-success">
          <span className="auth-success-icon">
            <MailCheck size={30} />
          </span>

          <h3>Check your email</h3>

          <p>
            If an account is associated with that email address, password
            recovery instructions will be sent to it.
          </p>

          <Link to="/login" className="button button-primary auth-submit">
            Return to sign in
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <FormField
            label="Email address"
            name="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
          />

          {(validationError || error) && (
            <p className="auth-error" role="alert">
              {validationError || error}
            </p>
          )}

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={loading}
          >
            {loading ? "Sending request..." : "Send recovery instructions"}
          </button>

          <p className="auth-switch">
            Remembered your password? <Link to="/login">Sign in</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
