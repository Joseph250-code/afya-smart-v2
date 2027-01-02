
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck
} from "lucide-react";

import { useAuth } from "../context/AuthContext.jsx";
import { supabase } from "../services/supabase";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";

function getRecoveryError() {
  const queryParams = new URLSearchParams(
    window.location.search
  );

  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, "")
  );

  const errorCode =
    queryParams.get("error_code") ||
    hashParams.get("error_code");

  const errorDescription =
    queryParams.get("error_description") ||
    hashParams.get("error_description");

  const error =
    queryParams.get("error") ||
    hashParams.get("error");

  if (
    errorCode === "otp_expired" ||
    errorCode === "access_denied" ||
    error === "access_denied"
  ) {
    return "Your password reset link has expired or is no longer valid. Request a new recovery link.";
  }

  if (errorDescription) {
    return errorDescription.replace(/\+/g, " ");
  }

  return "";
}

function hasRecoveryCallback() {
  const queryParams = new URLSearchParams(
    window.location.search
  );

  const hashParams = new URLSearchParams(
    window.location.hash.replace(/^#/, "")
  );

  return (
    queryParams.get("type") === "recovery" ||
    hashParams.get("type") === "recovery" ||
    queryParams.has("token_hash") ||
    queryParams.has("code") ||
    (
      hashParams.has("access_token") &&
      hashParams.has("refresh_token")
    )
  );
}

export default function ResetPassword() {
  const { resetPassword } = useAuth();

  const [form, setForm] = useState({
    password: "",
    confirmPassword: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [checkingRecovery, setCheckingRecovery] =
    useState(true);

  const [recoveryReady, setRecoveryReady] =
    useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let mounted = true;
    let recoveryEventReceived = false;

    const callbackError = getRecoveryError();

    if (callbackError) {
      setError(callbackError);
      setCheckingRecovery(false);
      return;
    }

    // Listen for Supabase's password recovery event.
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!mounted) return;

        if (
          event === "PASSWORD_RECOVERY" &&
          session
        ) {
          recoveryEventReceived = true;
          setRecoveryReady(true);
          setError("");
          setCheckingRecovery(false);
        }
      }
    );

    async function verifyRecoverySession() {
      try {
        // Give Supabase time to process the PKCE callback.
        await new Promise((resolve) =>
          setTimeout(resolve, 500)
        );

        const {
          data: { session },
          error: sessionError
        } = await supabase.auth.getSession();

        if (sessionError) {
          throw sessionError;
        }

        if (!mounted) return;

        // A PASSWORD_RECOVERY event is the strongest
        // confirmation that this is a recovery session.
        // The callback check supports cases where Supabase
        // processed the event before this page mounted.
        if (
          session &&
          (
            recoveryEventReceived ||
            hasRecoveryCallback()
          )
        ) {
          setRecoveryReady(true);
          setError("");
        } else {
          setRecoveryReady(false);
          setError(
            "This password reset link is invalid, expired, or incomplete. Request a new recovery link."
          );
        }
      } catch (sessionError) {
        if (mounted) {
          console.error(
            "Password recovery verification failed:",
            sessionError
          );

          setRecoveryReady(false);
          setError(
            "Unable to verify your recovery session. Your link may have expired. Request a new one."
          );
        }
      } finally {
        if (mounted) {
          setCheckingRecovery(false);
        }
      }
    }

    verifyRecoverySession();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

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

    if (!recoveryReady) {
      setError(
        "Your recovery session is invalid or expired. Request a new password reset link."
      );
      return;
    }

    if (form.password.length < 8) {
      setError(
        "Your password must contain at least 8 characters."
      );
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    try {
      setSubmitting(true);

      await resetPassword({
        password: form.password
      });

      setSuccess(true);
      setRecoveryReady(false);

      // Remove recovery information from the address bar.
      window.history.replaceState(
        {},
        document.title,
        "/reset-password"
      );
    } catch (requestError) {
      console.error(
        "Password reset failed:",
        requestError
      );

      setError(
        requestError.message ||
          "Unable to update your password. Your recovery link may have expired."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || checkingRecovery;

  return (
    <AuthLayout
      eyebrow="ACCOUNT SECURITY"
      title={
        success
          ? "Password updated"
          : "Create a new password"
      }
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
            Your password has been changed successfully.
            You can now sign in using your new password.
          </p>

          <Link
            to="/login"
            className="button button-primary auth-submit"
          >
            Continue to sign in
          </Link>
        </div>
      ) : checkingRecovery ? (
        <div className="auth-success">
          <div className="auth-success-icon">
            <LockKeyhole size={34} />
          </div>

          <h2>Verifying recovery link</h2>

          <p>
            Please wait while we verify your password
            recovery session.
          </p>
        </div>
      ) : !recoveryReady ? (
        <div className="auth-success">
          <div className="auth-success-icon">
            <LockKeyhole size={34} />
          </div>

          <h2>Invalid or expired link</h2>

          <p>
            {error ||
              "Your password reset link is no longer valid."}
          </p>

          <Link
            to="/forgot-password"
            className="button button-primary auth-submit"
          >
            Request a new recovery link
          </Link>
        </div>
      ) : (
        <form
          className="auth-form"
          onSubmit={handleSubmit}
        >
          <div className="auth-form-heading">
            <h2>Set your new password</h2>

            <p>
              Use at least 8 characters. Avoid reusing
              an old password.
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
              onClick={() =>
                setShowPassword((value) => !value)
              }
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>

          <div className="auth-password-field">
            <FormField
              label="Confirm new password"
              name="confirmPassword"
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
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
                showConfirmPassword
                  ? "Hide password"
                  : "Show password"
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
                Your recovery session must be valid
                before Supabase accepts your new password.
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="button button-primary auth-submit"
            disabled={busy}
          >
            {busy
              ? "Updating password..."
              : "Update password"}

            <LockKeyhole size={17} />
          </button>

          <p className="auth-switch">
            Remember your password?{" "}
            <Link to="/login">Sign in</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
