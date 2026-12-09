import { createContext, useContext, useEffect, useState } from "react";
// theme page
const THEME_KEY = "theme";
const ThemeContext = createContext(null);

function getSavedTheme() {
  try {
    return sessionStorage.getItem(THEME_KEY) || "light";
  } catch {
    return "light";
  }
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(getSavedTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      sessionStorage.setItem(THEME_KEY, theme);
      localStorage.removeItem(THEME_KEY);
    } catch {}
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
