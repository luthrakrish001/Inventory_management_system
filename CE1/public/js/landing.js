import { getCurrentUser } from "./api.js";
import { initThemeToggle } from "./theme.js";

initThemeToggle();

const user = getCurrentUser();
if (user) {
  document.getElementById("navLoginLink")?.classList.add("hidden");
  document.getElementById("navSignupLink")?.classList.add("hidden");
  document.getElementById("navDashboardLink")?.classList.remove("hidden");

  document.getElementById("heroSignupBtn")?.classList.add("hidden");
  document.getElementById("heroLoginBtn")?.classList.add("hidden");
  document.getElementById("heroDashboardBtn")?.classList.remove("hidden");

  const welcomeEl = document.getElementById("landingWelcomeBack");
  if (welcomeEl) {
    welcomeEl.textContent = `Welcome back, ${user.name} — pick up right where you left off.`;
    welcomeEl.classList.remove("hidden");
  }

  const finalCta = document.getElementById("landingFinalCta");
  if (finalCta) {
    finalCta.href = "dashboard.html";
    finalCta.textContent = "Go to Dashboard";
  }
}
