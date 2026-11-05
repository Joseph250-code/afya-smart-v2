
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import AuthLayout from "../components/AuthLayout";
import FormField from "../components/FormField";

function getRecoveryToken() {
  const queryParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, "")
  );

  return (
    queryParams.get("token") ||
    queryParams.get("token_hash") ||
    hashParams.get("access_token") ||
    ""
  );
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const { resetPassword, isLoading } = useAuth();

  const [form, setForm] = useState({
    password: "",
    confirmPassword: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const recoveryToken = getRecoveryToken();

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));

    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!recoveryToken) {
      setError(
        "This password reset link is invalid or incomplete. Request a new one."
      );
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

    try {
      setSubmitting(true);

      await resetPassword({
        token: recoveryToken,
        password: form.password
      });

      setSuccess(true);
    } catch (requestError) {
      setError(
        requestError.message ||
          "Unable to reset your password. Your link may have expired."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || isLoading;

  return (
    <AuthLayout
      eyebrow="ACCOUNT SECURITY"
      title={success ? "Password updated" : "Create a new password"}
      description={
        success
          ? "Your Afya Smart account password has been updated."
          : "Choose a new password to regain access to your account."
      }
      panelTitle="Your healthcare information stays protected."
      panelDescription="Secure account access helps protect your personal information and medical records."
    >
      {success ? (
        <div className="auth-success">
          <div className="auth-success-icon">
            <ShieldCheck size={34} />
          </div>

          <h2>Password reset successful</h2>

          <p>
            Your password has been changed successfully. You can now
            sign in using your new password.
          </p>

          <Link
            to="/login"
            className="button button-primary auth-submit"
          >
            Continue to sign in
          </Link>
        </div>
      ) : !recoveryToken ? (
        <div className="auth-success">
          <div className="auth-success-icon">
            <LockKeyhole size={34} />
          </div>

          <h2>Invalid or expired link</h2>

          <p>
            This password reset link is missing its recovery token.
            Request a new password reset link to continue.
          </p>

          <Link
            to="/forgot-password"
            className="button button-primary auth-submit"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form-heading">
            <h2>Set your new password</h2>
            <p>
              Use at least 8 characters. Avoid reusing an old password.
            </p>
          </div>

          <div className="auth-password-field">
            <FormField
              label="New password"
              name="password"
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={updateField}
              placeholder="Enter your new password"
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
              label="Confirm new password"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              value={form.confirmPassword}
              onChange={updateField}
              placeholder="Enter your new password again"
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
              <strong>Secure password update</strong>
              <p>
                Your recovery link must be valid and unused before
                the server accepts your new password.
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={busy}
          >
            {busy ? "Updating password..." : "Update password"}
            <LockKeyhole size={17} />
          </button>

          <p className="auth-switch">
            Remember your password? <Link to="/login">Sign in</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
