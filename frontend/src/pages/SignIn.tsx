import type { ChangeEvent, FormEvent } from "react";

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import AuthLayout from "../components/MedicalAuthLayout";
import FormField from "../components/FormField";

export default function Login() {
  const navigate = useNavigate();
  const { login, isLoading } = useAuth();

  const [form, setForm] = useState({
    identifier: "",
    password: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function updateField(event: ChangeEvent<HTMLInputElement>) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));

    setValidationError("");
    setRequestError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setValidationError("");
    setRequestError("");

    const identifier = form.identifier.trim();

    if (!identifier || !form.password) {
      setValidationError(
        "Enter your email or phone number and password."
      );
      return;
    }

    try {
      setSubmitting(true);

      await login({
        identifier,
        password: form.password
      });

      navigate("/dashboard", { replace: true });
    } catch (error) {
      setRequestError(
        (error instanceof Error ? error.message : "") || "Unable to sign in. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isFormLoading = submitting || isLoading;

  return (
    <AuthLayout
      eyebrow="WELCOME BACK"
      title="Welcome back."
      description="Sign in to your Afya Smart workspace."
      panelTitle="Your healthcare journey, all in one place."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <FormField
          label="Email or phone number"
          name="identifier"
          value={form.identifier}
          onChange={updateField}
          placeholder="you@example.com"
          autoComplete="username"
          required
        />

        <div className="auth-password-field">
          <FormField
            label="Password"
            name="password"
            type={showPassword ? "text" : "password"}
            value={form.password}
            onChange={updateField}
            placeholder="Enter your password"
            autoComplete="current-password"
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

        <div className="auth-form-options">
          <Link to="/forgot-password">Forgot password?</Link>
        </div>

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
          {isFormLoading ? "Signing in..." : "Sign in"}
          <LockKeyhole size={17} />
        </button>

        <p className="auth-switch">
          Don't have an account? <Link to="/register">Create an account</Link>
        </p>

        <div className="auth-divider">
          <span>OR</span>
        </div>

        <div className="auth-secondary-links">
          <Link to="/register">View all account registration options</Link>
        </div>
      </form>
    </AuthLayout>
  );
}
