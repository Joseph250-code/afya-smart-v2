
import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import FormField from "../components/FormField";

export default function Login({ onSubmit, loading = false, error = "" }) {
  const [form, setForm] = useState({
    identifier: "",
    password: ""
  });

  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState("");

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value
    }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    setValidationError("");

    if (!form.identifier.trim() || !form.password) {
      setValidationError("Enter your email or phone number and password.");
      return;
    }

    onSubmit?.({
      identifier: form.identifier.trim(),
      password: form.password
    });
  }

  return (
    <AuthLayout
      eyebrow="WELCOME BACK"
      title="Sign in to Afya Smart"
      description="Access your healthcare account securely."
      panelTitle="Your healthcare journey, all in one place."
    >
      <form className="auth-form" onSubmit={handleSubmit}>
        <FormField
          label="Email address or phone number"
          name="identifier"
          value={form.identifier}
          onChange={updateField}
          placeholder="Enter your email or phone number"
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
          {loading ? "Signing in..." : "Sign in"}
          <LockKeyhole size={17} />
        </button>

        <p className="auth-switch">
          Don't have an account? <Link to="/register">Create an account</Link>
        </p>

        <div className="auth-divider">
          <span>OR</span>
        </div>

        <div className="auth-secondary-links">
          <Link to="/register/staff">Healthcare professional registration</Link>
        </div>
      </form>
    </AuthLayout>
  );
}
