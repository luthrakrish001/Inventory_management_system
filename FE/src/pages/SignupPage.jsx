// Signup
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_SPECIAL_CHAR_REGEX,
  PASSWORD_UPPERCASE_REGEX,
  validateSignup,
} from "../utils/inventory";
import ThemeToggleButton from "../components/ThemeToggleButton";

export default function SignupPage() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.body.className = "auth-body";
    document.title = "Sign Up | InventoryPilot";
    return () => {
      document.body.className = "";
    };
  }, []);

  useEffect(() => {
    if (user) {
      navigate("/dashboard", { replace: true });
    }
  }, [user, navigate]);

  const rules = [
    {
      id: "ruleLength",
      label: `At least ${PASSWORD_MIN_LENGTH} characters`,
      passed: password.length >= PASSWORD_MIN_LENGTH,
    },
    {
      id: "ruleUppercase",
      label: "At least one uppercase letter",
      passed: PASSWORD_UPPERCASE_REGEX.test(password),
    },
    {
      id: "ruleSpecial",
      label: "At least one special character",
      passed: PASSWORD_SPECIAL_CHAR_REGEX.test(password),
    },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormError("");

    const { isValid, errors: validationErrors } = validateSignup({
      name,
      email,
      password,
      confirmPassword,
    });
    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      await signup(name, email, password);
      navigate("/login?signup=success", { replace: true });
    } catch (err) {
      setFormError(err.message || "Failed to create account. Please try again.");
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

          <h1 className="auth-title">Create your account</h1>
          <p className="auth-subtitle">Start tracking inventory in minutes.</p>

          <p className="form-error-text" id="signupFormError">
            {formError}
          </p>

          <form id="signupForm" onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label htmlFor="signupName">Full Name</label>
              <input
                type="text"
                id="signupName"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={errors.name ? "input-error" : ""}
              />
              <span className="error-text">{errors.name || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="signupEmail">Email</label>
              <input
                type="email"
                id="signupEmail"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={errors.email ? "input-error" : ""}
              />
              <span className="error-text">{errors.email || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="signupPassword">Password</label>
              <div className="password-field-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  id="signupPassword"
                  placeholder="At least 8 characters"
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
              <ul id="passwordChecklist" className="password-checklist">
                {rules.map((rule) => (
                  <li
                    key={rule.id}
                    id={rule.id}
                    className={rule.passed ? "rule-passed" : "rule-failed"}
                  >
                    {rule.passed ? "✓ " : "✗ "}
                    {rule.label}
                  </li>
                ))}
              </ul>
              <span className="error-text">{errors.password || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="signupConfirmPassword">Confirm Password</label>
              <div className="password-field-wrapper">
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  id="signupConfirmPassword"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={errors.confirmPassword ? "input-error" : ""}
                />
                <button
                  type="button"
                  className="toggle-password-btn"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? "🙈" : "👁️"}
                </button>
              </div>
              <span className="error-text">{errors.confirmPassword || ""}</span>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="auth-switch">
            Already have an account? <Link to="/login">Log in</Link>
          </p>
        </div>
      </div>
    </>
  );
}
