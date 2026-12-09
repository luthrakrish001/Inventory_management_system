// Login Page
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { validateLogin } from "../utils/inventory";
import ThemeToggleButton from "../components/ThemeToggleButton";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formBanner, setFormBanner] = useState(() =>
    searchParams.get("signup") === "success"
      ? { text: "Account created successfully. Please log in.", isSuccess: true }
      : { text: "", isSuccess: false }
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.body.className = "auth-body";
    document.title = "Log In | InventoryPilot";
    return () => {
      document.body.className = "";
    };
  }, []);

  useEffect(() => {
    if (user) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormBanner({ text: "", isSuccess: false });

    const { isValid, errors: validationErrors } = validateLogin({ email, password });
    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setFormBanner({
        text: err.message || "Failed to log in. Please try again.",
        isSuccess: false,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <ThemeToggleButton className="auth-theme-toggle" />

      <div className="auth-wrapper">
        <div className="auth-card">
          <Link to="/" className="brand auth-brand">
            <span className="brand-mark">IP</span>
            <span className="brand-name">
              Inventory<strong>Pilot</strong>
            </span>
          </Link>

          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-subtitle">Log in to manage your inventory.</p>

          <p
            className={`form-error-text ${formBanner.isSuccess ? "form-success-text" : ""}`.trim()}
            id="loginFormError"
          >
            {formBanner.text}
          </p>

          <form id="loginForm" onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label htmlFor="loginEmail">Email</label>
              <input
                type="email"
                id="loginEmail"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={errors.email ? "input-error" : ""}
              />
              <span className="error-text">{errors.email || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="loginPassword">Password</label>
              <div className="password-field-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  id="loginPassword"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={errors.password ? "input-error" : ""}
                />
                <button
                  type="button"
                  className="toggle-password-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "🙈" : "👁️"}
                </button>
              </div>
              <span className="error-text">{errors.password || ""}</span>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Logging in..." : "Log In"}
            </button>
          </form>

          <p className="auth-switch">
            Don&apos;t have an account? <Link to="/signup">Sign up</Link>
          </p>
        </div>
      </div>
    </>
  );
}
