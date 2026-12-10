// api

const API_BASE_URL = "https://inventory-management-system-1-t3vm.onrender.com/api"

// window.location.port === "5000" || window.location.port === "5173" || !window.location.port
//   ? "/api"
//   : `http://${window.location.hostname || "localhost"}:5000/api`;

export function getAuthToken() {
  try {
    return sessionStorage.getItem("token") || "";
  } catch {
    return "";
  }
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
    if (storeId) {
      sessionStorage.setItem("activeStoreId", storeId);
    } else {
      sessionStorage.removeItem("activeStoreId");
    }
  } catch { }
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
  const map = readStoreTokensMap();
  return map[storeId] || "";
}

export function setStoreToken(storeId, token) {
  if (!storeId) return;
  try {
    const map = readStoreTokensMap();
    if (token) {
      map[storeId] = token;
    } else {
      delete map[storeId];
    }
    sessionStorage.setItem("storeTokens", JSON.stringify(map));
  } catch { }
}

export function clearAllStoreTokens() {
  try {
    sessionStorage.removeItem("storeTokens");
  } catch { }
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

  const response = await fetch(url, {
    ...options,
    headers,
  });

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
      try {
        localStorage.removeItem("token");
      } catch { }
    }
    return res;
  },

  getProfile: () => apiRequest("/auth/me"),

  logout: () => {
    try {
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("activeStoreId");
      sessionStorage.removeItem("storeTokens");
      localStorage.removeItem("token");
    } catch { }
  },
};

export const ProductAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/products${query ? `?${query}` : ""}`);
  },
  getById: (id) => apiRequest(`/products/${id}`),
  create: (product) =>
    apiRequest("/products", {
      method: "POST",
      body: JSON.stringify(product),
    }),
  update: (id, updates) =>
    apiRequest(`/products/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    }),
  delete: (id) =>
    apiRequest(`/products/${id}`, {
      method: "DELETE",
    }),
};

export const CategoryAPI = {
  getAll: () => apiRequest("/categories"),
  create: (name) =>
    apiRequest("/categories", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
  delete: (idOrName) =>
    apiRequest(`/categories/${encodeURIComponent(idOrName)}`, {
      method: "DELETE",
    }),
};

export const SaleAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/sales${query ? `?${query}` : ""}`);
  },
  getByProduct: (productId) => apiRequest(`/sales/product/${productId}`),
  record: (sale) =>
    apiRequest("/sales", {
      method: "POST",
      body: JSON.stringify(sale),
    }),
  delete: (id) =>
    apiRequest(`/sales/${id}`, {
      method: "DELETE",
    }),
};

export const ReorderAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/reorders${query ? `?${query}` : ""}`);
  },
  place: (reorder) =>
    apiRequest("/reorders", {
      method: "POST",
      body: JSON.stringify(reorder),
    }),
  updateStatus: (id, status, notes) =>
    apiRequest(`/reorders/${id}`, {
      method: "PUT",
      body: JSON.stringify({ status, notes }),
    }),
  delete: (id, revertStock = false) =>
    apiRequest(`/reorders/${id}${revertStock ? "?revertStock=true" : ""}`, {
      method: "DELETE",
    }),
};

export const AnalyticsAPI = {
  getDashboard: () => apiRequest("/analytics/dashboard"),
};

export const VoiceMessageAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return apiRequest(`/voice-messages${query ? `?${query}` : ""}`);
  },
  create: (payload) =>
    apiRequest("/voice-messages", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, updates) =>
    apiRequest(`/voice-messages/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    }),
  delete: (id) =>
    apiRequest(`/voice-messages/${id}`, {
      method: "DELETE",
    }),
};

export const StoreAPI = {
  getAll: () => apiRequest("/stores"),
  create: (payload) =>
    apiRequest("/stores", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, updates) =>
    apiRequest(`/stores/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    }),
  updateMpin: (id, payload) =>
    apiRequest(`/stores/${id}/mpin`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  verifyMpin: (id, mpin) =>
    apiRequest(`/stores/${id}/verify-mpin`, {
      method: "POST",
      body: JSON.stringify({ mpin }),
    }),
  delete: (id) => {
    const storeToken = getStoreToken(id);
    return apiRequest(`/stores/${id}`, {
      method: "DELETE",
      ...(storeToken ? { headers: { "X-Store-Token": storeToken } } : {}),
    });
  },
};
