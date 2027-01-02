
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";

export default function ForgotPassword() {
  const { recoverPassword, isLoading } = useAuth();

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setError("Enter the email address associated with your account.");
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    try {
      setSubmitting(true);
      await recoverPassword(normalizedEmail);
      setSubmitted(true);
    } catch (requestError) {
      setError(
        requestError.message ||
          "Unable to process your request. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || isLoading;

  return (
    <AuthLayout
      eyebrow="ACCOUNT RECOVERY"
      title={submitted ? "Check your email" : "Forgot your password?"}
      description={
        submitted
          ? "If an account exists with that email address, password recovery instructions will be sent."
          : "Enter your registered email address and we will help you regain access to your account."
      }
      panelTitle="Your health information deserves protection."
      panelDescription="Afya Smart uses secure account recovery procedures to help protect your personal and medical information."
    >
      {submitted ? (
        <div className="auth-success">
          <div className="auth-success-icon">
            <Mail size={34} />
          </div>

          <h2>Recovery request submitted</h2>

          <p>
            Check your inbox for a password reset link. If you do not see
            it, check your spam or junk folder.
          </p>

          <p>
            For security reasons, we do not reveal whether an email
            address is registered with Afya Smart.
          </p>

          <Link
            to="/login"
            className="button button-primary auth-submit"
          >
            Return to sign in
          </Link>

          <button
            type="button"
            className="auth-text-button"
            onClick={() => {
              setSubmitted(false);
              setEmail("");
              setError("");
            }}
          >
            Submit another recovery request
          </button>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-heading">
            <h2>Reset your password</h2>
            <p>
              Use the email address linked to your Afya Smart account.
            </p>
          </div>

          <FormField
            label="Registered email address"
            name="email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError("");
            }}
            placeholder="name@example.com"
            autoComplete="email"
            required
          />

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <div className="auth-approval-notice">
            <ShieldCheck size={20} />
            <div>
              <strong>Secure password recovery</strong>
              <p>
                Your password will not be changed until you complete
                the verification process using the recovery link.
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={busy}
          >
            {busy ? "Sending recovery link..." : "Send recovery link"}
            <Mail size={17} />
          </button>

          <Link to="/login" className="auth-back-link">
            <ArrowLeft size={16} />
            Back to sign in
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
