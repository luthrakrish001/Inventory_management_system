const API_BASE_URL = "/api";

export function getAuthToken() {
  try {
    return sessionStorage.getItem("token") || "";
  } catch {
    return "";
  }
}

export function getCurrentUser() {
  try {
    const raw = sessionStorage.getItem("currentUser");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setCurrentUser(user) {
  try {
    if (user) sessionStorage.setItem("currentUser", JSON.stringify(user));
    else sessionStorage.removeItem("currentUser");
  } catch {}
}

export function getActiveStoreId() {
  try {
    return sessionStorage.getItem("activeStoreId") || "";
  } catch {
    return "";
  }
}

export function setActiveStoreId(storeId) {
  try {
    if (storeId) sessionStorage.setItem("activeStoreId", storeId);
    else sessionStorage.removeItem("activeStoreId");
  } catch {}
}

function readStoreTokensMap() {
  try {
    const raw = sessionStorage.getItem("storeTokens");
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getStoreToken(storeId) {
  if (!storeId) return "";
  return readStoreTokensMap()[storeId] || "";
}

export function setStoreToken(storeId, token) {
  if (!storeId) return;
  try {
    const map = readStoreTokensMap();
    if (token) map[storeId] = token;
    else delete map[storeId];
    sessionStorage.setItem("storeTokens", JSON.stringify(map));
  } catch {}
}

export function clearAllStoreTokens() {
  try {
    sessionStorage.removeItem("storeTokens");
  } catch {}
}

async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const token = getAuthToken();
  const storeId = getActiveStoreId();
  const storeToken = getStoreToken(storeId);
  const includeStoreHeader =
    storeId && !endpoint.startsWith("/auth") && !endpoint.startsWith("/stores");

  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(includeStoreHeader ? { "X-Store-Id": storeId } : {}),
    ...(includeStoreHeader && storeToken ? { "X-Store-Token": storeToken } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(url, { ...options, headers });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "An API error occurred");
  }
  return data;
}

export const AuthAPI = {
  register: (name, email, password) =>
    apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify({ name, email, password }),
    }),
  login: async (email, password) => {
    const res = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    if (res.token) {
      sessionStorage.setItem("token", res.token);
    }
    if (res.user) {
      setCurrentUser({
        id: res.user.id || res.user._id,
        name: res.user.name,
        email: res.user.email,
      });
    }
    return res;
  },
  getProfile: () => apiRequest("/auth/me"),
  logout: () => {
    try {
      sessionStorage.removeItem("currentUser");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("activeStoreId");
      sessionStorage.removeItem("storeTokens");
      localStorage.clear();
    } catch {}
  },
};

export const ProductAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/products${query ? `?${query}` : ""}`);
  },
  create: (product) =>
    apiRequest("/products", { method: "POST", body: JSON.stringify(product) }),
  update: (id, updates) =>
    apiRequest(`/products/${id}`, { method: "PUT", body: JSON.stringify(updates) }),
  delete: (id) => apiRequest(`/products/${id}`, { method: "DELETE" }),
};

export const CategoryAPI = {
  getAll: () => apiRequest("/categories"),
  create: (name) =>
    apiRequest("/categories", { method: "POST", body: JSON.stringify({ name }) }),
  delete: (idOrName) =>
    apiRequest(`/categories/${encodeURIComponent(idOrName)}`, { method: "DELETE" }),
};

export const SaleAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/sales${query ? `?${query}` : ""}`);
  },
  record: (sale) =>
    apiRequest("/sales", { method: "POST", body: JSON.stringify(sale) }),
  delete: (id) => apiRequest(`/sales/${id}`, { method: "DELETE" }),
};

export const ReorderAPI = {
  place: (reorder) =>
    apiRequest("/reorders", { method: "POST", body: JSON.stringify(reorder) }),
  delete: (id, revertStock = false) =>
    apiRequest(`/reorders/${id}${revertStock ? "?revertStock=true" : ""}`, {
      method: "DELETE",
    }),
};

export const VoiceMessageAPI = {
  getAll: () => apiRequest("/voice-messages"),
  create: (payload) =>
    apiRequest("/voice-messages", { method: "POST", body: JSON.stringify(payload) }),
  update: (id, updates) =>
    apiRequest(`/voice-messages/${id}`, { method: "PUT", body: JSON.stringify(updates) }),
  delete: (id) => apiRequest(`/voice-messages/${id}`, { method: "DELETE" }),
};

export const StoreAPI = {
  getAll: () => apiRequest("/stores"),
  create: (payload) =>
    apiRequest("/stores", { method: "POST", body: JSON.stringify(payload) }),
  update: (id, updates) =>
    apiRequest(`/stores/${id}`, { method: "PUT", body: JSON.stringify(updates) }),
  updateMpin: (id, payload) =>
    apiRequest(`/stores/${id}/mpin`, { method: "PUT", body: JSON.stringify(payload) }),
  verifyMpin: (id, mpin) =>
    apiRequest(`/stores/${id}/verify-mpin`, { method: "POST", body: JSON.stringify({ mpin }) }),
  delete: (id) => {
    const storeToken = getStoreToken(id);
    return apiRequest(`/stores/${id}`, {
      method: "DELETE",
      ...(storeToken ? { headers: { "X-Store-Token": storeToken } } : {}),
    });
  },
};
