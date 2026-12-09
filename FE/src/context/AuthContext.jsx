import { createContext, useContext, useState } from "react";
import { AuthAPI } from "../services/api";

const SESSION_USER_KEY = "currentUser";
const AuthContext = createContext(null);

// Clear legacy localStorage entries once on module load
try {
  const legacyKeys = ["currentUser", "token", "products", "sales", "categories", "reorders", "users"];
  legacyKeys.forEach((k) => localStorage.removeItem(k));
} catch {}

function readStoredUser() {
  try {
    const raw = sessionStorage.getItem(SESSION_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);

  const login = async (email, password) => {
    const res = await AuthAPI.login(email, password);
    if (!res || !res.user) {
      throw new Error(res?.error || "Invalid email or password");
    }
    const sessionUser = {
      id: res.user.id || res.user._id,
      name: res.user.name,
      email: res.user.email,
    };
    try {
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(sessionUser));
    } catch {}
    setUser(sessionUser);
    return sessionUser;
  };

  const signup = async (name, email, password) => {
    const res = await AuthAPI.register(name, email, password);
    if (!res || !res.user) {
      throw new Error(res?.error || "Registration failed in MongoDB");
    }
    return res.user;
  };

  const logout = () => {
    AuthAPI.logout();
    try {
      sessionStorage.removeItem(SESSION_USER_KEY);
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("activeStoreId");
      sessionStorage.removeItem("storeTokens");
      localStorage.clear();
    } catch {}
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
