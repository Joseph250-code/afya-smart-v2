
import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate
} from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function AuthPage({ mode = "login" }) {
  const isRegister = mode === "register";

  const navigate = useNavigate();
  const location = useLocation();

  const { login, register } = useAuth();

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    confirm_password: ""
  });

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const updateField = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const email = form.email.trim().toLowerCase();

    if (isRegister) {
      if (form.full_name.trim().length < 2) {
        setError("Please enter your full name.");
        return;
      }

      if (form.password !== form.confirm_password) {
        setError("Your passwords do not match.");
        return;
      }

      if (form.password.length < 8) {
        setError("Your password must contain at least 8 characters.");
        return;
      }

      if (!form.phone.trim()) {
        setError("Please enter your phone number.");
        return;
      }
    }

    if (!email) {
      setError("Please enter your email address.");
      return;
    }

    setSubmitting(true);

    try {
      if (isRegister) {
        const result = await register({
          full_name: form.full_name.trim(),
          email,
          phone: form.phone.trim(),
          password: form.password
        });

        if (result.session) {
          navigate("/dashboard", { replace: true });
        } else {
          setSuccess(
            "Your account has been created. Check your email for a confirmation link before signing in."
          );

          setForm((current) => ({
            ...current,
            password: "",
            confirm_password: ""
          }));
        }
      } else {
        await login({
          email,
          password: form.password
        });

        const destination =
          location.state?.from?.pathname || "/dashboard";

        navigate(destination, { replace: true });
      }
    } catch (err) {
      setError(
        err.message || "Authentication failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <aside className="auth-aside">
        <Link to="/" className="brand auth-brand">
          <span className="brand-symbol">A+</span>
          <span>
            Afya<span className="brand-light">Smart</span>
          </span>
        </Link>

        <div className="auth-aside-content">
          <span className="section-eyebrow">
            CONNECTED HEALTHCARE
          </span>

          <h1>
            Healthcare management, made more connected.
          </h1>

          <p>
            A secure workspace for patients and healthcare professionals.
          </p>

          <div className="auth-aside-note">
            <span>✚</span>

            <div>
              <strong>One connected platform</strong>
              <small>
                Care teams, patients and hospital operations.
              </small>
            </div>
          </div>
        </div>

        <span className="auth-copyright">
          © {new Date().getFullYear()} Afya Smart
        </span>
      </aside>

      <section className="auth-main">
        <div className="auth-form-wrap">
          <Link to="/" className="mobile-brand brand">
            <span className="brand-symbol">A+</span>
            <span>
              Afya<span className="brand-light">Smart</span>
            </span>
          </Link>

          <span className="section-eyebrow">
            {isRegister ? "JOIN AFYA SMART" : "WELCOME BACK"}
          </span>

          <h2>
            {isRegister
              ? "Create your account"
              : "Sign in to Afya Smart"}
          </h2>

          <p className="auth-intro">
            {isRegister
              ? "Enter your details to get started."
              : "Enter your account details to continue."}
          </p>

          {error && (
            <div
              className="form-alert error-alert"
              role="alert"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              className="form-alert success-alert"
              role="status"
            >
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {isRegister && (
              <>
                <label>
                  Full name

                  <input
                    type="text"
                    name="full_name"
                    value={form.full_name}
                    onChange={updateField}
                    placeholder="Your full name"
                    autoComplete="name"
                    minLength={2}
                    required
                  />
                </label>

                <label>
                  Phone number

                  <input
                    type="tel"
                    name="phone"
                    value={form.phone}
                    onChange={updateField}
                    placeholder="07XX XXX XXX"
                    autoComplete="tel"
                    required
                  />
                </label>
              </>
            )}

            <label>
              Email address

              <input
                type="email"
                name="email"
                value={form.email}
                onChange={updateField}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Password

              <input
                type="password"
                name="password"
                value={form.password}
                onChange={updateField}
                placeholder="Enter your password"
                autoComplete={
                  isRegister
                    ? "new-password"
                    : "current-password"
                }
                minLength={8}
                required
              />
            </label>

            {isRegister && (
              <label>
                Confirm password

                <input
                  type="password"
                  name="confirm_password"
                  value={form.confirm_password}
                  onChange={updateField}
                  placeholder="Confirm your password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </label>
            )}

            {!isRegister && (
              <div className="form-options">
                <span>
                  Use your registered account details
                </span>

                <Link to="/forgot-password">
                  Forgot password?
                </Link>
              </div>
            )}

            <button
              type="submit"
              className="button button-primary auth-submit"
              disabled={submitting}
            >
              {submitting
                ? "Please wait..."
                : isRegister
                  ? "Create account"
                  : "Sign in"}

              {!submitting && <span>→</span>}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister
              ? "Already have an account?"
              : "New to Afya Smart?"}
            {" "}

            <Link to={isRegister ? "/login" : "/register"}>
              {isRegister ? "Sign in" : "Create an account"}
            </Link>
          </p>

          <p className="auth-security">
            Your access to hospital information is controlled by
            your account and approved permissions.
          </p>
        </div>
      </section>
    </main>
  );
}
