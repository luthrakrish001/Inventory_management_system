const THEME_KEY = "theme";

export function getSavedTheme() {
  try {
    return sessionStorage.getItem(THEME_KEY) || "light";
  } catch {
    return "light";
  }
}

export function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    sessionStorage.setItem(THEME_KEY, theme);
    localStorage.removeItem(THEME_KEY);
  } catch {}
  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    const isDark = theme === "dark";
    btn.textContent = isDark ? "☀️" : "🌙";
    btn.setAttribute("aria-label", isDark ? "Switch to light theme" : "Switch to dark theme");
    btn.setAttribute("title", isDark ? "Switch to light theme" : "Switch to dark theme");
  }
}

export function initThemeToggle() {
  applyTheme(getSavedTheme());
  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    btn.addEventListener("click", () => {
      const next = getSavedTheme() === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }
}
