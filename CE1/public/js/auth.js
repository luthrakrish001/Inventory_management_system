import { AuthAPI, getCurrentUser } from "./api.js";
import { initThemeToggle } from "./theme.js";
import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_SPECIAL_CHAR_REGEX,
  PASSWORD_UPPERCASE_REGEX,
  validateLogin,
  validateSignup,
} from "./utils.js";

initThemeToggle();

if (getCurrentUser()) {
  window.location.replace("dashboard.html");
}

function bindPasswordToggle(btnId, inputId) {
  const btn = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  if (!btn || !input) return;
  btn.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "🙈" : "👁️";
    btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
  });
}

/* ================= LOGIN PAGE ================= */
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  bindPasswordToggle("toggleLoginPassword", "loginPassword");

  const params = new URLSearchParams(window.location.search);
  const banner = document.getElementById("loginFormError");
  if (params.get("signup") === "success" && banner) {
    banner.textContent = "Account created successfully. Please log in.";
    banner.classList.add("form-success-text");
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const emailInput = document.getElementById("loginEmail");
    const passwordInput = document.getElementById("loginPassword");
    const emailErr = document.getElementById("loginEmailError");
    const passErr = document.getElementById("loginPasswordError");
    const submitBtn = document.getElementById("loginSubmitBtn");

    emailInput.classList.remove("input-error");
    passwordInput.classList.remove("input-error");
    emailErr.textContent = "";
    passErr.textContent = "";
    banner.textContent = "";
    banner.classList.remove("form-success-text");

    const { isValid, errors } = validateLogin({
      email: emailInput.value,
      password: passwordInput.value,
    });
    if (!isValid) {
      if (errors.email) {
        emailInput.classList.add("input-error");
        emailErr.textContent = errors.email;
      }
      if (errors.password) {
        passwordInput.classList.add("input-error");
        passErr.textContent = errors.password;
      }
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Logging in...";
    try {
      await AuthAPI.login(emailInput.value, passwordInput.value);
      window.location.replace("dashboard.html");
    } catch (err) {
      banner.textContent = err.message || "Failed to log in. Please try again.";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Log In";
    }
  });
}

/* ================= SIGNUP PAGE ================= */
const signupForm = document.getElementById("signupForm");
if (signupForm) {
  bindPasswordToggle("toggleSignupPassword", "signupPassword");
  bindPasswordToggle("toggleSignupConfirmPassword", "signupConfirmPassword");

  const passwordInput = document.getElementById("signupPassword");
  const ruleLength = document.getElementById("ruleLength");
  const ruleUppercase = document.getElementById("ruleUppercase");
  const ruleSpecial = document.getElementById("ruleSpecial");

  passwordInput.addEventListener("input", () => {
    const val = passwordInput.value;
    const lenOk = val.length >= PASSWORD_MIN_LENGTH;
    const upOk = PASSWORD_UPPERCASE_REGEX.test(val);
    const spOk = PASSWORD_SPECIAL_CHAR_REGEX.test(val);

    ruleLength.className = lenOk ? "rule-passed" : "rule-failed";
    ruleLength.textContent = `${lenOk ? "✓" : "✗"} At least ${PASSWORD_MIN_LENGTH} characters`;

    ruleUppercase.className = upOk ? "rule-passed" : "rule-failed";
    ruleUppercase.textContent = `${upOk ? "✓" : "✗"} At least one uppercase letter`;

    ruleSpecial.className = spOk ? "rule-passed" : "rule-failed";
    ruleSpecial.textContent = `${spOk ? "✓" : "✗"} At least one special character`;
  });

  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("signupName");
    const emailInput = document.getElementById("signupEmail");
    const confirmInput = document.getElementById("signupConfirmPassword");
    const formError = document.getElementById("signupFormError");
    const submitBtn = document.getElementById("signupSubmitBtn");

    const errorMap = {
      name: [nameInput, document.getElementById("signupNameError")],
      email: [emailInput, document.getElementById("signupEmailError")],
      password: [passwordInput, document.getElementById("signupPasswordError")],
      confirmPassword: [confirmInput, document.getElementById("signupConfirmPasswordError")],
    };

    Object.values(errorMap).forEach(([inp, span]) => {
      inp.classList.remove("input-error");
      span.textContent = "";
    });
    formError.textContent = "";

    const { isValid, errors } = validateSignup({
      name: nameInput.value,
      email: emailInput.value,
      password: passwordInput.value,
      confirmPassword: confirmInput.value,
    });

    if (!isValid) {
      Object.entries(errors).forEach(([key, msg]) => {
        if (errorMap[key]) {
          errorMap[key][0].classList.add("input-error");
          errorMap[key][1].textContent = msg;
        }
      });
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Creating account...";
    try {
      await AuthAPI.register(nameInput.value.trim(), emailInput.value.trim(), passwordInput.value);
      window.location.replace("login.html?signup=success");
    } catch (err) {
      formError.textContent = err.message || "Failed to create account. Please try again.";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Create Account";
    }
  });
}
