import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate
} from "react-router-dom";

import { useAuth } from "../contexts/AuthContext";

export default function AuthPage({ mode = "login" }) {
  const isRegister = mode === "register";

  const { login, register } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const [accountType, setAccountType] = useState("patient");

  const [formData, setFormData] = useState({
    full_name: "",
    phone: "",
    email: "",
    password: "",
    confirm_password: ""
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const updateField = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value
    }));
  };

  const validateForm = () => {
    if (isRegister) {
      if (formData.full_name.trim().length < 2) {
        return "Enter your full name.";
      }

      if (!formData.phone.trim()) {
        return "Enter your phone number.";
      }

      if (formData.password.length < 8) {
        return "Your password must contain at least 8 characters.";
      }

      if (formData.password !== formData.confirm_password) {
        return "Your passwords do not match.";
      }
    }

    if (!formData.email.trim()) {
      return "Enter your email address.";
    }

    if (!formData.password) {
      return "Enter your password.";
    }

    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      if (isRegister) {
        await register({
          full_name: formData.full_name.trim(),
          phone: formData.phone.trim(),
          email: formData.email.trim().toLowerCase(),
          password: formData.password,
          account_type: accountType
        });

        setSuccess(
          accountType === "staff"
            ? "Your staff account has been created. Check your email for confirmation instructions. Your hospital administrator must approve your staff access before you can use a staff dashboard."
            : "Your patient account has been created. Check your email for confirmation instructions before signing in."
        );

        setFormData({
          full_name: "",
          phone: "",
          email: "",
          password: "",
          confirm_password: ""
        });
      } else {
        await login({
          email: formData.email.trim().toLowerCase(),
          password: formData.password
        });

        const destination =
          location.state?.from?.pathname || "/dashboard";

        navigate(destination, { replace: true });
      }
    } catch (requestError) {
      setError(
        requestError.message ||
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-header">
          <Link to="/" className="auth-logo">
            Afya Smart
          </Link>

          <p className="auth-eyebrow">
            YOUR HEALTHCARE, CONNECTED
          </p>

          <h1>
            {isRegister
              ? "Create your account"
              : "Welcome back"}
          </h1>

          <p>
            {isRegister
              ? "Join Afya Smart to access connected healthcare services."
              : "Sign in to continue to your Afya Smart workspace."}
          </p>
        </div>

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="auth-alert auth-alert-success" role="status">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {isRegister && (
            <>
              <div className="form-group">
                <label htmlFor="account_type">
                  Account type
                </label>

                <select
                  id="account_type"
                  value={accountType}
                  onChange={(event) => setAccountType(event.target.value)}
                  disabled={loading}
                >
                  <option value="patient">Patient</option>
                  <option value="staff">Healthcare staff</option>
                </select>

                {accountType === "staff" && (
                  <small>
                    Staff access requires approval from a hospital
                    administrator. Creating this account does not
                    automatically assign you a hospital or professional role.
                  </small>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="full_name">
                  Full name
                </label>

                <input
                  id="full_name"
                  name="full_name"
                  type="text"
                  placeholder="Enter your full name"
                  value={formData.full_name}
                  onChange={updateField}
                  autoComplete="name"
                  required
                  disabled={loading}
                />
              </div>

              <div className="form-group">
                <label htmlFor="phone">
                  Phone number
                </label>

                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="e.g. 0712345678"
                  value={formData.phone}
                  onChange={updateField}
                  autoComplete="tel"
                  required
                  disabled={loading}
                />
              </div>
            </>
          )}

          <div className="form-group">
            <label htmlFor="email">
              Email address
            </label>

            <input
              id="email"
              name="email"
              type="email"
              placeholder="you@example.com"
              value={formData.email}
              onChange={updateField}
              autoComplete="email"
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">
              Password
            </label>

            <input
              id="password"
              name="password"
              type="password"
              placeholder="Enter your password"
              value={formData.password}
              onChange={updateField}
              autoComplete={
                isRegister ? "new-password" : "current-password"
              }
              required
              disabled={loading}
            />
          </div>

          {isRegister && (
            <div className="form-group">
              <label htmlFor="confirm_password">
                Confirm password
              </label>

              <input
                id="confirm_password"
                name="confirm_password"
                type="password"
                placeholder="Confirm your password"
                value={formData.confirm_password}
                onChange={updateField}
                autoComplete="new-password"
                required
                disabled={loading}
              />
            </div>
          )}

          {!isRegister && (
            <div className="auth-form-options">
              <Link to="/forgot-password">
                Forgot password?
              </Link>
            </div>
          )}

          <button
            type="submit"
            className="auth-submit-button"
            disabled={loading}
          >
            {loading
              ? "Please wait..."
              : isRegister
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <div className="auth-footer">
          {isRegister ? (
            <p>
              Already have an account?{" "}
              <Link to="/login">Sign in</Link>
            </p>
          ) : (
            <p>
              Don't have an account?{" "}
              <Link to="/register">Create one</Link>
            </p>
          )}
        </div>

        <div className="auth-security-note">
          Your information is protected by Afya Smart's
          authentication and access controls.
        </div>
      </section>
    </main>
  );
}
