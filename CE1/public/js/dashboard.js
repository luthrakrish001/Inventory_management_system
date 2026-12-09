import {
  AuthAPI,
  CategoryAPI,
  clearAllStoreTokens,
  getActiveStoreId,
  getCurrentUser,
  getStoreToken,
  ProductAPI,
  ReorderAPI,
  SaleAPI,
  setActiveStoreId,
  setStoreToken,
  StoreAPI,
  VoiceMessageAPI,
} from "./api.js";
import { initThemeToggle } from "./theme.js";
import {
  addDaysToDate,
  calculateTotalInventoryValue,
  escapeHtml,
  fetchInrToUsdRate,
  formatDateForDisplay,
  getDailySalesSummary,
  getInitials,
  getProductForecast,
  getSoldProductsSummary,
  getTodayDate,
  getTopSellingProducts,
  parseVoiceCommand,
  randomInt,
  readImageAsBase64,
  validateCategoryName,
  validateProduct,
  validateReorder,
  validateSale,
} from "./utils.js";

initThemeToggle();

const currentUser = getCurrentUser();
if (!currentUser) {
  window.location.replace("login.html");
}

/* ================= APPLICATION STATE ================= */
const state = {
  activeSection: "dashboard",
  stores: [],
  activeStoreId: getActiveStoreId(),
  products: [],
  categories: [],
  sales: [],
  voiceMessages: [],
  searchTerm: "",
  statusFilter: "all",
  categoryFilter: "all",
  sortBy: "name",
  dailySalesDate: getTodayDate(),
  usdRate: undefined,
  editingProduct: null,
  selectedImageData: null,
  suppliersList: [{ name: "", unitPrice: "" }],
  reorderTarget: null,
  reorderSelectedSupplier: "__custom__",
  mpinPromptStore: null,
  mpinCanCancel: false,
  quickSellingId: null,
};

/* ================= TOAST ================= */
let toastTimer = null;
let toastActionHandler = null;

function hideToast() {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  toastActionHandler = null;
  document.getElementById("toast")?.classList.add("hidden");
  document.getElementById("toastActionBtn")?.classList.add("hidden");
}

function showToast(message, type = "", options = {}) {
  const { actionLabel = "", onAction = null, duration } = options;
  const toastEl = document.getElementById("toast");
  const msgEl = document.getElementById("toastMessage");
  const actionBtn = document.getElementById("toastActionBtn");
  if (!toastEl || !msgEl || !actionBtn) return;

  if (toastTimer) clearTimeout(toastTimer);
  toastActionHandler = onAction;

  msgEl.textContent = message;
  toastEl.className = `toast ${type ? `toast-${type}` : ""}`.trim();

  if (actionLabel && onAction) {
    actionBtn.textContent = actionLabel;
    actionBtn.disabled = false;
    actionBtn.classList.remove("hidden");
  } else {
    actionBtn.classList.add("hidden");
  }

  const ms = duration || (onAction ? 6500 : 2500);
  toastTimer = setTimeout(hideToast, ms);
}

document.getElementById("toastActionBtn")?.addEventListener("click", async () => {
  if (!toastActionHandler) return;
  const fn = toastActionHandler;
  const btn = document.getElementById("toastActionBtn");
  btn.disabled = true;
  btn.textContent = "Undoing...";
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  try {
    await fn();
  } finally {
    toastActionHandler = null;
    hideToast();
  }
});

/* ================= HELPERS ================= */
function getActiveStore() {
  return state.stores.find((s) => s.id === state.activeStoreId) || state.stores[0] || null;
}

function isActiveStoreLocked() {
  const active = getActiveStore();
  return Boolean(active && active.hasMpin && !getStoreToken(active.id));
}

function getSupplierSummary(product) {
  if (Array.isArray(product.suppliers) && product.suppliers.length > 0) {
    return product.suppliers.map((s) => s.name).join(", ");
  }
  return product.dealer || "";
}

function renderThumbHtml(product) {
  if (product.image) {
    return `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" class="product-thumb" />`;
  }
  return `<div class="product-thumb-placeholder">${escapeHtml(getInitials(product.name))}</div>`;
}

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
});

/* ================= DATA LOADING ================= */
async function loadCategories() {
  try {
    const res = await CategoryAPI.getAll();
    if (res?.data) {
      const cats = res.data.map((c) => (typeof c === "string" ? c : c.name));
      state.categories = Array.from(new Set(cats)).sort((a, b) => a.localeCompare(b));
      if (state.categoryFilter !== "all" && !state.categories.includes(state.categoryFilter)) {
        state.categoryFilter = "all";
      }
    }
  } catch (err) {
    console.error("Failed to load categories:", err);
  }
}

async function loadProducts() {
  try {
    const res = await ProductAPI.getAll();
    if (res?.data) {
      state.products = res.data.map((p) => ({ ...p, id: p._id || p.id }));
    }
  } catch (err) {
    console.error("Failed to load products:", err);
  }
}

async function loadSales() {
  try {
    const res = await SaleAPI.getAll();
    if (res?.data) {
      state.sales = res.data.map((s) => ({
        ...s,
        id: s._id || s.id,
        productId: s.productId?._id || s.productId || s.product,
      }));
    }
  } catch (err) {
    console.error("Failed to load sales:", err);
  }
}

async function loadVoiceMessages() {
  try {
    const res = await VoiceMessageAPI.getAll();
    if (res?.data) {
      state.voiceMessages = res.data.map((m) => ({ ...m, id: m._id || m.id }));
    }
  } catch (err) {
    console.error("Failed to load voice messages:", err);
  }
}

async function loadStoreData() {
  await Promise.all([loadCategories(), loadProducts(), loadSales(), loadVoiceMessages()]);
  renderAll();
}

function clearStoreData() {
  state.products = [];
  state.categories = [];
  state.sales = [];
  state.voiceMessages = [];
  renderAll();
}

async function loadStores() {
  try {
    const res = await StoreAPI.getAll();
    if (res?.data) {
      const list = res.data.map((s) => ({ ...s, id: s._id || s.id }));
      state.stores = list;
      const savedId = getActiveStoreId();
      const match = list.find((s) => s.id === savedId) || list[0];
      if (match) {
        setActiveStoreId(match.id);
        state.activeStoreId = match.id;
      }
      renderStoreSwitcher();
      return { list, active: match || null };
    }
  } catch (err) {
    console.error("Failed to load stores:", err);
  }
  return { list: [], active: null };
}

/* ================= RENDERING ================= */
function renderUserInfo() {
  if (!currentUser) return;
  document.getElementById("topbarAvatar").textContent = getInitials(currentUser.name);
  document.getElementById("topbarUserName").textContent = currentUser.name || "—";
  document.getElementById("topbarUserEmail").textContent = currentUser.email || "—";
}

function renderStoreSwitcher() {
  const select = document.getElementById("storeSwitcherSelect");
  const lockBtn = document.getElementById("lockStoreBtn");
  const active = getActiveStore();

  if (select) {
    select.innerHTML = state.stores
      .map(
        (s) =>
          `<option value="${escapeHtml(s.id)}">${escapeHtml(s.hasMpin ? `🔒 ${s.name}` : s.name)}</option>`
      )
      .join("");
    select.value = state.activeStoreId || "";
  }

  if (lockBtn) {
    if (active?.hasMpin && !isActiveStoreLocked()) {
      lockBtn.classList.remove("hidden");
    } else {
      lockBtn.classList.add("hidden");
    }
  }
}

function renderCategoryFilter() {
  const select = document.getElementById("categoryFilter");
  if (!select) return;
  select.innerHTML =
    `<option value="all">All Categories</option>` +
    state.categories
      .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
      .join("");
  select.value = state.categoryFilter;
}

function renderNavigation() {
  const locked = isActiveStoreLocked();
  const lockedPanel = document.getElementById("storeLockedPanel");
  const views = {
    dashboard: document.getElementById("dashboardView"),
    products: document.getElementById("soldProductsView"),
    alerts: document.getElementById("reorderView"),
    voice: document.getElementById("voiceNotesView"),
  };

  document.querySelectorAll(".nav-link[data-section]").forEach((link) => {
    link.classList.toggle("active", link.dataset.section === state.activeSection);
  });

  if (locked) {
    const active = getActiveStore();
    document.getElementById("storeLockedTitle").textContent = `${active?.name || "Store"} is Locked`;
    lockedPanel?.classList.remove("hidden");
    Object.values(views).forEach((v) => v?.classList.add("hidden"));
  } else {
    lockedPanel?.classList.add("hidden");
    Object.entries(views).forEach(([key, el]) => {
      el?.classList.toggle("hidden", key !== state.activeSection);
    });
  }

  const newVoiceCount = state.voiceMessages.filter((m) => m.status === "New").length;
  const badge = document.getElementById("voiceNavBadge");
  if (badge) {
    if (newVoiceCount > 0) {
      badge.textContent = String(newVoiceCount);
      badge.classList.remove("hidden");
    } else {
      badge.classList.add("hidden");
    }
  }
}

function getProductsWithForecast() {
  return state.products.map((p) => ({
    ...p,
    forecast: getProductForecast(p, state.sales),
  }));
}

function renderDashboardView(productsWithForecast) {
  const healthyCount = productsWithForecast.filter((p) => p.forecast.status === "healthy").length;
  const needsReorder = productsWithForecast
    .filter((p) => p.forecast.status === "reorder")
    .sort((a, b) => a.stock - b.stock);

  const totalValue = calculateTotalInventoryValue(state.products);
  document.getElementById("statTotalProducts").textContent = String(state.products.length);
  document.getElementById("statHealthy").textContent = String(healthyCount);
  document.getElementById("statReorder").textContent = String(needsReorder.length);
  document.getElementById("statTotalSales").textContent = String(state.sales.length);
  document.getElementById("statInventoryValue").textContent = `₹${totalValue.toLocaleString("en-IN")}`;

  const usdEl = document.getElementById("statInventoryValueUsd");
  if (state.usdRate === undefined) usdEl.textContent = "Fetching live USD rate…";
  else if (state.usdRate === null) usdEl.textContent = "USD rate unavailable right now";
  else usdEl.textContent = `≈ $${(totalValue * state.usdRate).toFixed(2)} USD`;

  const banner = document.getElementById("alertBanner");
  const alertText = document.getElementById("alertText");
  if (needsReorder.length > 0) {
    banner.classList.remove("hidden");
    alertText.textContent = `${needsReorder.length} product(s) need reordering: ${needsReorder.map((p) => p.name).join(", ")}`;
  } else {
    banner.classList.add("hidden");
  }

  // End-of-Day Summary
  const todayStr = getTodayDate();
  const todaySummary = getDailySalesSummary(state.products, state.sales, todayStr);
  const activeStore = getActiveStore();
  document.getElementById("eodEyebrow").textContent =
    `End-of-Day Summary${activeStore ? ` · ${activeStore.name}` : ""}`;
  document.getElementById("eodHeading").textContent =
    `Today's Closing Snapshot · ${formatDateForDisplay(todayStr)}`;
  document.getElementById("eodUnitsSold").textContent = String(todaySummary.totalItemsSold);
  document.getElementById("eodRevenue").textContent =
    `₹${todaySummary.totalRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  document.getElementById("eodProfit").textContent =
    `₹${todaySummary.totalProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  document.getElementById("eodLowStockCount").textContent = String(needsReorder.length);
  const lowStockCard = document.getElementById("eodLowStockCard");
  lowStockCard.className = `eod-metric ${needsReorder.length > 0 ? "eod-metric-danger" : "eod-metric-success"}`;

  // Top Selling Products
  const topSelling = getTopSellingProducts(state.products, state.sales);
  const topEmpty = document.getElementById("topProductsEmpty");
  const topList = document.getElementById("topProductsList");
  if (topSelling.length === 0) {
    topEmpty.classList.remove("hidden");
    topList.classList.add("hidden");
  } else {
    topEmpty.classList.add("hidden");
    topList.classList.remove("hidden");
    const maxQty = topSelling[0].quantitySold;
    topList.innerHTML = topSelling
      .map((entry, idx) => {
        const pct = maxQty > 0 ? Math.round((entry.quantitySold / maxQty) * 100) : 0;
        return `
          <div class="top-product-row">
            <span class="top-product-rank">#${idx + 1}</span>
            <div class="top-product-info">
              <span class="top-product-name">${escapeHtml(entry.product.name)}</span>
              <div class="top-product-bar-track">
                <div class="top-product-bar-fill" style="width: ${pct}%"></div>
              </div>
            </div>
            <span class="top-product-qty mono">${entry.quantitySold} sold</span>
          </div>
        `;
      })
      .join("");
  }

  // Filter & Sort Inventory Table
  let visible = productsWithForecast;
  const term = state.searchTerm.trim().toLowerCase();
  if (term) visible = visible.filter((p) => p.name.toLowerCase().includes(term));
  if (state.categoryFilter !== "all") visible = visible.filter((p) => p.category === state.categoryFilter);
  if (state.statusFilter !== "all") visible = visible.filter((p) => p.forecast.status === state.statusFilter);

  visible = [...visible].sort((a, b) => {
    switch (state.sortBy) {
      case "stock":
        return a.stock - b.stock;
      case "demand":
        return b.forecast.averageDemand - a.forecast.averageDemand;
      case "reorder":
        return b.forecast.reorderPoint - a.forecast.reorderPoint;
      case "name":
      default:
        return a.name.localeCompare(b.name);
    }
  });

  const tbody = document.getElementById("productsTableBody");
  const emptyState = document.getElementById("emptyState");
  if (visible.length === 0) {
    tbody.innerHTML = "";
    emptyState.classList.remove("hidden");
  } else {
    emptyState.classList.add("hidden");
    tbody.innerHTML = visible
      .map((p) => {
        const { averageDemand, reorderPoint, status } = p.forecast;
        const supplierText = getSupplierSummary(p);
        const badge =
          status === "reorder"
            ? `<span class="badge badge-danger">🔴 Needs Reorder</span>`
            : `<span class="badge badge-healthy">🟢 Healthy</span>`;
        return `
          <tr data-id="${escapeHtml(p.id)}">
            <td>
              <div class="product-cell">
                ${renderThumbHtml(p)}
                <div>
                  <div class="product-name">${escapeHtml(p.name)}</div>
                  ${supplierText ? `<div class="product-suppliers-sub">From: ${escapeHtml(supplierText)}</div>` : ""}
                </div>
              </div>
            </td>
            <td><span class="product-category">${escapeHtml(p.category)}</span></td>
            <td class="mono">₹${p.costPrice}</td>
            <td class="mono">₹${p.sellingPrice}</td>
            <td class="mono">${p.stock}</td>
            <td class="mono">${averageDemand}</td>
            <td class="mono">${p.leadTime}d</td>
            <td class="mono">${p.safetyStock}</td>
            <td class="mono">${reorderPoint}</td>
            <td>${badge}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn btn-sm btn-sold-one" data-action="quick-sell" data-id="${escapeHtml(p.id)}" ${p.stock <= 0 || state.quickSellingId === p.id ? "disabled" : ""}>
                  ${state.quickSellingId === p.id ? "..." : "-1 Sold"}
                </button>
                <button type="button" class="btn-icon-sm primary" title="Reorder from supplier" data-action="reorder" data-id="${escapeHtml(p.id)}">&#8635;</button>
                <button type="button" class="btn-icon-sm primary" title="Edit" data-action="edit" data-id="${escapeHtml(p.id)}">&#9998;</button>
                <button type="button" class="btn-icon-sm danger" title="Delete" data-action="delete" data-id="${escapeHtml(p.id)}">&#128465;</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }
}

function renderSoldProductsView() {
  const todayStr = getTodayDate();
  const activeStore = getActiveStore();
  document.getElementById("printReportMeta").textContent =
    `Store: ${activeStore ? activeStore.name : currentUser?.name || "Store Owner"} · Owner: ${currentUser?.name || "—"} · Daily Date: ${formatDateForDisplay(state.dailySalesDate || todayStr)}`;
  document.getElementById("printReportDate").textContent = `Printed on ${formatDateForDisplay(todayStr)}`;

  const soldSummary = getSoldProductsSummary(state.products, state.sales);
  document.getElementById("statSoldTotalItems").textContent = String(soldSummary.totalItemsSold);
  document.getElementById("statSoldTotalRevenue").textContent =
    `₹${soldSummary.totalRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  document.getElementById("statSoldTotalProfit").textContent =
    `₹${soldSummary.totalProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  const dailySummary = getDailySalesSummary(state.products, state.sales, state.dailySalesDate || todayStr);
  document.getElementById("dailyItemsSold").textContent = String(dailySummary.totalItemsSold);
  document.getElementById("dailyRevenue").textContent =
    `₹${dailySummary.totalRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  document.getElementById("dailyProfit").textContent =
    `₹${dailySummary.totalProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

  const dailyBody = document.getElementById("dailySalesTableBody");
  const dailyEmpty = document.getElementById("dailySalesEmptyState");
  if (dailySummary.dailyProducts.length === 0) {
    dailyBody.innerHTML = "";
    dailyEmpty.classList.remove("hidden");
  } else {
    dailyEmpty.classList.add("hidden");
    dailyBody.innerHTML = dailySummary.dailyProducts
      .map(
        (entry) => `
          <tr>
            <td><div class="product-cell">${renderThumbHtml(entry.product)}<div class="product-name">${escapeHtml(entry.product.name)}</div></div></td>
            <td><span class="product-category">${escapeHtml(entry.product.category)}</span></td>
            <td class="mono">${entry.quantitySold}</td>
            <td class="mono">₹${entry.revenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
            <td class="mono">₹${entry.profit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
          </tr>
        `
      )
      .join("");
  }

  const soldBody = document.getElementById("soldProductsTableBody");
  const soldEmpty = document.getElementById("soldProductsEmptyState");
  if (soldSummary.soldProducts.length === 0) {
    soldBody.innerHTML = "";
    soldEmpty.classList.remove("hidden");
  } else {
    soldEmpty.classList.add("hidden");
    soldBody.innerHTML = soldSummary.soldProducts
      .map(
        (entry) => `
          <tr>
            <td><div class="product-cell">${renderThumbHtml(entry.product)}<div class="product-name">${escapeHtml(entry.product.name)}</div></div></td>
            <td><span class="product-category">${escapeHtml(entry.product.category)}</span></td>
            <td class="mono">${entry.quantitySold}</td>
            <td class="mono">₹${entry.revenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
            <td class="mono">₹${entry.profit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
          </tr>
        `
      )
      .join("");
  }
}

function renderReorderView(productsWithForecast) {
  const needsReorder = productsWithForecast
    .filter((p) => p.forecast.status === "reorder")
    .sort((a, b) => a.stock - b.stock);

  const tbody = document.getElementById("reorderTableBody");
  const empty = document.getElementById("reorderEmptyState");
  if (needsReorder.length === 0) {
    tbody.innerHTML = "";
    empty.classList.remove("hidden");
  } else {
    empty.classList.add("hidden");
    tbody.innerHTML = needsReorder
      .map((p) => {
        const supplierText = getSupplierSummary(p);
        return `
          <tr>
            <td>
              <div class="product-cell">
                ${renderThumbHtml(p)}
                <div>
                  <div class="product-name">${escapeHtml(p.name)}</div>
                  ${supplierText ? `<div class="product-suppliers-sub">From: ${escapeHtml(supplierText)}</div>` : ""}
                </div>
              </div>
            </td>
            <td><span class="product-category">${escapeHtml(p.category)}</span></td>
            <td class="mono">₹${p.costPrice}</td>
            <td class="mono">₹${p.sellingPrice}</td>
            <td class="mono">${p.stock}</td>
            <td class="mono">${p.forecast.averageDemand}</td>
            <td class="mono">${p.leadTime}d</td>
            <td class="mono">${p.safetyStock}</td>
            <td class="mono">${p.forecast.reorderPoint}</td>
            <td><button type="button" class="btn btn-sm btn-primary" data-action="reorder" data-id="${escapeHtml(p.id)}">Reorder</button></td>
            <td>
              <div class="row-actions">
                <button type="button" class="btn-icon-sm primary" title="Edit" data-action="edit" data-id="${escapeHtml(p.id)}">&#9998;</button>
                <button type="button" class="btn-icon-sm danger" title="Delete" data-action="delete" data-id="${escapeHtml(p.id)}">&#128465;</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }
}

function renderVoiceView() {
  const listEl = document.getElementById("voiceMessagesList");
  const emptyEl = document.getElementById("voiceEmptyState");
  if (state.voiceMessages.length === 0) {
    emptyEl.classList.remove("hidden");
    listEl.classList.add("hidden");
    listEl.innerHTML = "";
  } else {
    emptyEl.classList.add("hidden");
    listEl.classList.remove("hidden");
    listEl.innerHTML = state.voiceMessages
      .map((msg) => {
        const mins = Math.floor((msg.durationSeconds || 0) / 60);
        const secs = (msg.durationSeconds || 0) % 60;
        const dur = `${mins}:${String(secs).padStart(2, "0")}`;
        const ts = msg.createdAt
          ? new Date(msg.createdAt).toLocaleString("en-IN", {
              day: "numeric",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "";
        return `
          <div class="voice-message-card">
            <div class="voice-message-top">
              <div class="voice-message-meta">
                <span class="voice-sender">${escapeHtml(msg.senderName || "Store User")}</span>
                <span class="product-category">${escapeHtml(msg.category)}</span>
                <span class="badge ${msg.status === "Reviewed" ? "badge-healthy" : "badge-danger"}">
                  ${msg.status === "Reviewed" ? "✓ Reviewed" : "● New"}
                </span>
              </div>
              <span class="voice-timestamp mono">${dur} · ${escapeHtml(ts)}</span>
            </div>
            <audio controls src="${escapeHtml(msg.audioData)}" class="voice-audio-player"></audio>
            ${msg.actionSummary ? `<div class="voice-action-badge">⚡ ${escapeHtml(msg.actionSummary)}</div>` : ""}
            ${msg.transcript ? `<p class="voice-transcript-text">&ldquo;${escapeHtml(msg.transcript)}&rdquo;</p>` : ""}
            <div class="voice-message-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-voice-action="toggle" data-id="${escapeHtml(msg.id)}">
                ${msg.status === "Reviewed" ? "Mark as New" : "Mark Reviewed"}
              </button>
              <button type="button" class="btn-icon-sm danger" title="Delete voice message" data-voice-action="delete" data-id="${escapeHtml(msg.id)}">&#128465;</button>
            </div>
          </div>
        `;
      })
      .join("");
  }
}

function renderAll() {
  renderStoreSwitcher();
  renderCategoryFilter();
  renderNavigation();
  const productsWithForecast = getProductsWithForecast();
  renderDashboardView(productsWithForecast);
  renderSoldProductsView();
  renderReorderView(productsWithForecast);
  renderVoiceView();
}

/* ================= EVENT LISTENERS: NAV & FILTERS ================= */
document.querySelectorAll(".nav-link[data-section]").forEach((link) => {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    state.activeSection = link.dataset.section;
    renderNavigation();
  });
});

document.getElementById("navRecordSale")?.addEventListener("click", (e) => {
  e.preventDefault();
  openSaleModal();
});

document.getElementById("searchInput")?.addEventListener("input", (e) => {
  state.searchTerm = e.target.value;
  renderDashboardView(getProductsWithForecast());
});

document.getElementById("filterStatus")?.addEventListener("change", (e) => {
  state.statusFilter = e.target.value;
  renderDashboardView(getProductsWithForecast());
});

document.getElementById("categoryFilter")?.addEventListener("change", (e) => {
  state.categoryFilter = e.target.value;
  renderDashboardView(getProductsWithForecast());
});

document.getElementById("sortBy")?.addEventListener("change", (e) => {
  state.sortBy = e.target.value;
  renderDashboardView(getProductsWithForecast());
});

document.getElementById("dailySalesDate")?.addEventListener("change", (e) => {
  state.dailySalesDate = e.target.value;
  renderSoldProductsView();
});

document.getElementById("eodViewDailyBtn")?.addEventListener("click", () => {
  state.dailySalesDate = getTodayDate();
  document.getElementById("dailySalesDate").value = state.dailySalesDate;
  state.activeSection = "products";
  renderAll();
});

document.getElementById("eodPrintBtn")?.addEventListener("click", () => {
  state.dailySalesDate = getTodayDate();
  document.getElementById("dailySalesDate").value = state.dailySalesDate;
  state.activeSection = "products";
  renderAll();
  setTimeout(() => window.print(), 150);
});

document.getElementById("printSalesBtn")?.addEventListener("click", () => window.print());

document.getElementById("logoutBtn")?.addEventListener("click", () => {
  if (window.confirm("Log out of InventoryPilot?")) {
    AuthAPI.logout();
    window.location.replace("login.html");
  }
});

/* ================= TABLE ROW ACTIONS ================= */
async function handleRowAction(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const action = btn.dataset.action;
  const product = state.products.find((p) => p.id === btn.dataset.id);
  if (!product) return;

  if (action === "quick-sell") {
    if (state.quickSellingId || product.stock <= 0) return;
    state.quickSellingId = product.id;
    renderDashboardView(getProductsWithForecast());
    try {
      const res = await SaleAPI.record({
        productId: product.id,
        quantity: 1,
        date: getTodayDate(),
      });
      await Promise.all([loadSales(), loadProducts()]);
      renderAll();
      const saleId = res.data._id || res.data.id;
      showToast(`Sold 1 × ${product.name}.`, "success", {
        actionLabel: "Undo",
        onAction: () => undoSale(saleId),
      });
    } catch (err) {
      showToast(err.message || "Failed to record sale.", "error");
    } finally {
      state.quickSellingId = null;
      renderDashboardView(getProductsWithForecast());
    }
  } else if (action === "reorder") {
    openReorderModal(product);
  } else if (action === "edit") {
    openProductModal(product);
  } else if (action === "delete") {
    if (!window.confirm(`Delete "${product.name}"? This will permanently remove it from the database.`)) return;
    try {
      await ProductAPI.delete(product.id);
      await Promise.all([loadProducts(), loadSales()]);
      renderAll();
      showToast("Product deleted.", "success");
    } catch (err) {
      showToast(err.message || "Failed to delete product.", "error");
    }
  }
}

document.getElementById("productsTableBody")?.addEventListener("click", handleRowAction);
document.getElementById("reorderTableBody")?.addEventListener("click", handleRowAction);

async function undoSale(saleId) {
  try {
    await SaleAPI.delete(saleId);
    await Promise.all([loadSales(), loadProducts()]);
    renderAll();
    showToast("Sale undone — stock restored.", "success");
  } catch (err) {
    showToast(err.message || "Could not undo sale.", "error");
  }
}

async function undoReorder(reorderId) {
  try {
    await ReorderAPI.delete(reorderId, true);
    await loadProducts();
    renderAll();
    showToast("Reorder undone — stock reverted.", "success");
  } catch (err) {
    showToast(err.message || "Could not undo reorder.", "error");
  }
}

/* ================= PRODUCT MODAL ================= */
function renderSupplierRows() {
  const container = document.getElementById("suppliersRowsContainer");
  if (!container) return;
  container.innerHTML = state.suppliersList
    .map(
      (row, idx) => `
      <div class="supplier-input-row" data-idx="${idx}">
        <input type="text" class="supplier-name-input" placeholder="Company ${idx + 1} (e.g. Apple Distro)" value="${escapeHtml(row.name)}" />
        <input type="number" class="supplier-price-input" min="0" step="0.01" placeholder="Price ₹ (optional)" value="${escapeHtml(row.unitPrice)}" />
        <button type="button" class="btn-icon-sm danger remove-supplier-btn" title="Remove company">&times;</button>
      </div>
    `
    )
    .join("");
}

function populateProductCategorySelect(selectedCat = "") {
  const select = document.getElementById("productCategory");
  const options = [...state.categories];
  if (selectedCat && !options.includes(selectedCat)) {
    options.push(selectedCat);
    options.sort((a, b) => a.localeCompare(b));
  }
  select.innerHTML =
    `<option value="">-- Select a category --</option>` +
    options.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join("");
  select.value = selectedCat || "";
}

function openProductModal(editing = null) {
  state.editingProduct = editing;
  state.selectedImageData = null;

  document.getElementById("productModalTitle").textContent = editing ? "Edit Product" : "Add Product";
  document.getElementById("saveProductBtn").textContent = editing ? "Update Product" : "Save Product";

  const preview = document.getElementById("photoPreview");
  const placeholder = document.getElementById("photoPlaceholder");
  const fileInput = document.getElementById("productImage");
  if (fileInput) fileInput.value = "";

  if (editing) {
    document.getElementById("productName").value = editing.name ?? "";
    populateProductCategorySelect(editing.category ?? "");
    document.getElementById("productCP").value = editing.costPrice ?? "";
    document.getElementById("productSP").value = editing.sellingPrice ?? "";
    document.getElementById("productStock").value = editing.stock ?? "";
    document.getElementById("productLeadTime").value = editing.leadTime ?? "";
    document.getElementById("productSafetyStock").value = editing.safetyStock ?? "";
    state.suppliersList =
      Array.isArray(editing.suppliers) && editing.suppliers.length > 0
        ? editing.suppliers.map((s) => ({
            name: s.name || "",
            unitPrice: s.unitPrice !== undefined && s.unitPrice !== null ? String(s.unitPrice) : "",
          }))
        : editing.dealer
          ? [{ name: editing.dealer, unitPrice: "" }]
          : [{ name: "", unitPrice: "" }];
    if (editing.image) {
      preview.src = editing.image;
      preview.classList.remove("hidden");
      placeholder.classList.add("hidden");
    } else {
      preview.classList.add("hidden");
      placeholder.classList.remove("hidden");
    }
  } else {
    document.getElementById("productForm").reset();
    populateProductCategorySelect("");
    state.suppliersList = [{ name: "", unitPrice: "" }];
    preview.classList.add("hidden");
    placeholder.classList.remove("hidden");
  }

  ["productNameError", "productCategoryError", "productCPError", "productSPError", "productStockError", "productLeadTimeError", "productSafetyStockError"].forEach(
    (id) => (document.getElementById(id).textContent = "")
  );
  renderSupplierRows();
  openModal("productModal");
}

document.getElementById("openAddProductBtn")?.addEventListener("click", () => openProductModal(null));
document.getElementById("manageCategoriesFromProductBtn")?.addEventListener("click", () => openCategoriesModal());

document.getElementById("photoUploadBox")?.addEventListener("click", () => {
  document.getElementById("productImage")?.click();
});

document.getElementById("productImage")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const base64 = await readImageAsBase64(file);
    state.selectedImageData = base64;
    const preview = document.getElementById("photoPreview");
    preview.src = base64;
    preview.classList.remove("hidden");
    document.getElementById("photoPlaceholder").classList.add("hidden");
  } catch {
    showToast("Could not read that image. Try a different file.", "error");
  }
});

document.getElementById("addSupplierRowBtn")?.addEventListener("click", () => {
  state.suppliersList.push({ name: "", unitPrice: "" });
  renderSupplierRows();
});

document.getElementById("suppliersRowsContainer")?.addEventListener("input", (e) => {
  const rowEl = e.target.closest(".supplier-input-row");
  if (!rowEl) return;
  const idx = Number(rowEl.dataset.idx);
  if (e.target.classList.contains("supplier-name-input")) {
    state.suppliersList[idx].name = e.target.value;
  } else if (e.target.classList.contains("supplier-price-input")) {
    state.suppliersList[idx].unitPrice = e.target.value;
  }
});

document.getElementById("suppliersRowsContainer")?.addEventListener("click", (e) => {
  const btn = e.target.closest(".remove-supplier-btn");
  if (!btn) return;
  const idx = Number(btn.closest(".supplier-input-row").dataset.idx);
  state.suppliersList =
    state.suppliersList.length <= 1
      ? [{ name: "", unitPrice: "" }]
      : state.suppliersList.filter((_, i) => i !== idx);
  renderSupplierRows();
});

document.getElementById("productForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cleanedSuppliers = state.suppliersList
    .map((s) => ({
      name: s.name.trim(),
      unitPrice: s.unitPrice !== "" && !isNaN(s.unitPrice) ? Number(s.unitPrice) : null,
    }))
    .filter((s) => s.name !== "");

  const values = {
    name: document.getElementById("productName").value,
    category: document.getElementById("productCategory").value,
    costPrice: document.getElementById("productCP").value,
    sellingPrice: document.getElementById("productSP").value,
    stock: document.getElementById("productStock").value,
    leadTime: document.getElementById("productLeadTime").value,
    safetyStock: document.getElementById("productSafetyStock").value,
    dealer: cleanedSuppliers[0]?.name || "",
    suppliers: cleanedSuppliers,
  };

  const errIds = {
    name: "productNameError",
    category: "productCategoryError",
    costPrice: "productCPError",
    sellingPrice: "productSPError",
    stock: "productStockError",
    leadTime: "productLeadTimeError",
    safetyStock: "productSafetyStockError",
  };
  Object.values(errIds).forEach((id) => (document.getElementById(id).textContent = ""));

  const { isValid, errors } = validateProduct(values, state.products, state.editingProduct?.id || null);
  if (!isValid) {
    Object.entries(errors).forEach(([k, msg]) => {
      if (errIds[k]) document.getElementById(errIds[k]).textContent = msg;
    });
    return;
  }

  const payload = {
    name: values.name.trim(),
    category: values.category.trim(),
    costPrice: Number(values.costPrice),
    sellingPrice: Number(values.sellingPrice),
    stock: Number(values.stock),
    leadTime: Number(values.leadTime),
    safetyStock: Number(values.safetyStock),
    dealer: values.dealer,
    suppliers: values.suppliers,
    ...(state.editingProduct
      ? state.selectedImageData !== null
        ? { image: state.selectedImageData }
        : {}
      : { image: state.selectedImageData || "" }),
  };

  const saveBtn = document.getElementById("saveProductBtn");
  saveBtn.disabled = true;
  saveBtn.textContent = "Saving...";
  try {
    if (state.editingProduct) {
      await ProductAPI.update(state.editingProduct.id, payload);
      showToast("Product updated.", "success");
    } else {
      await ProductAPI.create(payload);
      showToast("Product saved.", "success");
    }
    await loadProducts();
    renderAll();
    closeModal("productModal");
  } catch (err) {
    showToast(err.message || "Failed to save product.", "error");
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = state.editingProduct ? "Update Product" : "Save Product";
  }
});

/* ================= SALE MODAL ================= */
function openSaleModal() {
  const select = document.getElementById("saleProduct");
  select.innerHTML =
    `<option value="">-- Select a product --</option>` +
    state.products
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${p.stock} in stock)</option>`)
      .join("");
  document.getElementById("saleQuantity").value = "";
  document.getElementById("saleDate").value = getTodayDate();
  document.getElementById("saleProductError").textContent = "";
  document.getElementById("saleQuantityError").textContent = "";
  openModal("saleModal");
}

document.getElementById("saleForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const values = {
    productId: document.getElementById("saleProduct").value,
    quantity: document.getElementById("saleQuantity").value,
    date: document.getElementById("saleDate").value,
  };
  document.getElementById("saleProductError").textContent = "";
  document.getElementById("saleQuantityError").textContent = "";

  const { isValid, errors } = validateSale(values, state.products);
  if (!isValid) {
    if (errors.productId) document.getElementById("saleProductError").textContent = errors.productId;
    if (errors.quantity) document.getElementById("saleQuantityError").textContent = errors.quantity;
    return;
  }

  const btn = document.getElementById("saveSaleBtn");
  btn.disabled = true;
  btn.textContent = "Recording...";
  try {
    const res = await SaleAPI.record({
      productId: values.productId,
      quantity: Number(values.quantity),
      date: values.date || getTodayDate(),
    });
    await Promise.all([loadSales(), loadProducts()]);
    renderAll();
    closeModal("saleModal");
    const saleId = res.data._id || res.data.id;
    showToast("Sale recorded — stock updated.", "success", {
      actionLabel: "Undo",
      onAction: () => undoSale(saleId),
    });
  } catch (err) {
    showToast(err.message || "Failed to record sale.", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Record Sale";
  }
});

/* ================= REORDER MODAL ================= */
function updateReorderBill() {
  const qty = Number(document.getElementById("reorderQuantity").value) || 0;
  const price = Number(document.getElementById("reorderUnitPrice").value) || 0;
  const dealer =
    state.reorderSelectedSupplier === "__custom__"
      ? document.getElementById("reorderCustomSupplier").value.trim()
      : state.reorderSelectedSupplier;
  document.getElementById("reorderTotalLabel").textContent = `Total Bill${dealer ? ` (${dealer})` : ""}`;
  document.getElementById("reorderTotalBill").textContent =
    `₹${(qty * price).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function openReorderModal(product) {
  state.reorderTarget = product;
  const forecast = getProductForecast(product, state.sales);
  const suggested = Math.max(Math.ceil(forecast.reorderPoint - product.stock + product.safetyStock), 1);
  const expectedDate = addDaysToDate(getTodayDate(), randomInt(1, 7));

  document.getElementById("reorderProductName").textContent = product.name;
  document.getElementById("reorderStockSub").textContent = `Current stock: ${product.stock} unit(s)`;
  document.getElementById("reorderProductCategory").textContent = product.category;
  document.getElementById("reorderQuantity").value = String(suggested);
  document.getElementById("reorderExpectedDate").dataset.iso = expectedDate;
  document.getElementById("reorderExpectedDate").value = formatDateForDisplay(expectedDate);
  document.getElementById("reorderNotes").value = "";
  document.getElementById("reorderDealerError").textContent = "";
  document.getElementById("reorderQuantityError").textContent = "";
  document.getElementById("reorderUnitPriceError").textContent = "";

  const supplierOptions =
    Array.isArray(product.suppliers) && product.suppliers.length > 0
      ? product.suppliers.map((s) => ({
          name: s.name,
          unitPrice: s.unitPrice !== undefined && s.unitPrice !== null ? Number(s.unitPrice) : Number(product.costPrice) || 0,
        }))
      : product.dealer
        ? [{ name: product.dealer, unitPrice: Number(product.costPrice) || 0 }]
        : [];

  const cardsEl = document.getElementById("reorderSupplierCards");
  const customInput = document.getElementById("reorderCustomSupplier");
  customInput.value = "";

  if (supplierOptions.length > 0) {
    state.reorderSelectedSupplier = supplierOptions[0].name;
    document.getElementById("reorderUnitPrice").value = String(supplierOptions[0].unitPrice);
    cardsEl.classList.remove("hidden");
    customInput.classList.add("hidden");
    cardsEl.innerHTML =
      supplierOptions
        .map(
          (opt, idx) => `
          <button type="button" class="reorder-supplier-card ${idx === 0 ? "active" : ""}" data-supplier="${escapeHtml(opt.name)}" data-price="${opt.unitPrice}">
            <span class="reorder-supplier-name">${escapeHtml(opt.name)}</span>
            <span class="reorder-supplier-price mono">₹${opt.unitPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })} / unit</span>
          </button>
        `
        )
        .join("") +
      `<button type="button" class="reorder-supplier-card" data-supplier="__custom__" data-price="${Number(product.costPrice) || 0}">
        <span class="reorder-supplier-name">+ Other Company</span>
        <span class="reorder-supplier-price">Enter new supplier</span>
      </button>`;
  } else {
    state.reorderSelectedSupplier = "__custom__";
    document.getElementById("reorderUnitPrice").value = String(Number(product.costPrice) || 0);
    cardsEl.classList.add("hidden");
    cardsEl.innerHTML = "";
    customInput.classList.remove("hidden");
  }

  updateReorderBill();
  openModal("reorderModal");
}

document.getElementById("reorderSupplierCards")?.addEventListener("click", (e) => {
  const card = e.target.closest(".reorder-supplier-card");
  if (!card) return;
  state.reorderSelectedSupplier = card.dataset.supplier;
  document.getElementById("reorderUnitPrice").value = card.dataset.price;
  document.querySelectorAll("#reorderSupplierCards .reorder-supplier-card").forEach((c) => {
    c.classList.toggle("active", c === card);
  });
  document.getElementById("reorderCustomSupplier").classList.toggle("hidden", state.reorderSelectedSupplier !== "__custom__");
  document.getElementById("reorderDealerError").textContent = "";
  updateReorderBill();
});

["reorderQuantity", "reorderUnitPrice", "reorderCustomSupplier"].forEach((id) => {
  document.getElementById(id)?.addEventListener("input", updateReorderBill);
});

document.getElementById("reorderForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.reorderTarget) return;

  const dealer =
    state.reorderSelectedSupplier === "__custom__"
      ? document.getElementById("reorderCustomSupplier").value.trim()
      : state.reorderSelectedSupplier;

  const values = {
    quantity: document.getElementById("reorderQuantity").value,
    unitPrice: Number(document.getElementById("reorderUnitPrice").value) || 0,
    dealer,
    expectedDate: document.getElementById("reorderExpectedDate").dataset.iso || "",
    notes: document.getElementById("reorderNotes").value.trim(),
  };

  document.getElementById("reorderDealerError").textContent = "";
  document.getElementById("reorderQuantityError").textContent = "";
  document.getElementById("reorderUnitPriceError").textContent = "";

  const { isValid, errors } = validateReorder(values);
  if (!dealer) errors.dealer = "Please select or enter a company name to order from.";
  if (!isValid || errors.dealer) {
    if (errors.dealer) document.getElementById("reorderDealerError").textContent = errors.dealer;
    if (errors.quantity) document.getElementById("reorderQuantityError").textContent = errors.quantity;
    if (errors.unitPrice) document.getElementById("reorderUnitPriceError").textContent = errors.unitPrice;
    return;
  }

  const btn = document.getElementById("placeReorderBtn");
  btn.disabled = true;
  btn.textContent = "Placing...";
  try {
    const res = await ReorderAPI.place({
      productId: state.reorderTarget.id,
      quantity: Number(values.quantity),
      unitPrice: Number(values.unitPrice),
      dealer: values.dealer,
      expectedDate: values.expectedDate,
      notes: values.notes,
    });
    await loadProducts();
    renderAll();
    closeModal("reorderModal");
    const reorderId = res.data._id || res.data.id;
    const totalBill = res.data.quantity * res.data.unitPrice;
    const fromText = res.data.dealer ? ` from ${res.data.dealer}` : "";
    showToast(
      `Reorder placed${fromText}: ${res.data.quantity} unit(s) restocked, total bill ₹${totalBill.toLocaleString("en-IN", { maximumFractionDigits: 2 })}.`,
      "success",
      { actionLabel: "Undo", onAction: () => undoReorder(reorderId) }
    );
  } catch (err) {
    showToast(err.message || "Failed to place reorder.", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Place Reorder";
  }
});

/* ================= CATEGORIES MODAL ================= */
function renderCategoriesModalList() {
  const listEl = document.getElementById("categoriesList");
  const emptyEl = document.getElementById("categoriesEmptyState");
  if (state.categories.length === 0) {
    emptyEl.classList.remove("hidden");
    listEl.classList.add("hidden");
    listEl.innerHTML = "";
  } else {
    emptyEl.classList.add("hidden");
    listEl.classList.remove("hidden");
    listEl.innerHTML = [...state.categories]
      .sort((a, b) => a.localeCompare(b))
      .map(
        (cat) => `
        <li class="category-row">
          <span>${escapeHtml(cat)}</span>
          <button type="button" class="btn-icon-sm danger" data-delete-category="${escapeHtml(cat)}" title="Delete category">&#128465;</button>
        </li>
      `
      )
      .join("");
  }
}

function openCategoriesModal() {
  document.getElementById("newCategoryName").value = "";
  document.getElementById("categoryError").textContent = "";
  renderCategoriesModalList();
  openModal("categoriesModal");
}

document.getElementById("manageCategoriesBtn")?.addEventListener("click", openCategoriesModal);

document.getElementById("categoryForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("newCategoryName");
  const errEl = document.getElementById("categoryError");
  errEl.textContent = "";

  const { isValid, error } = validateCategoryName(input.value, state.categories);
  if (!isValid) {
    errEl.textContent = error;
    return;
  }

  const btn = document.getElementById("addCategoryBtn");
  btn.disabled = true;
  btn.textContent = "Adding...";
  try {
    await CategoryAPI.create(input.value.trim());
    input.value = "";
    await loadCategories();
    renderCategoriesModalList();
    renderCategoryFilter();
    populateProductCategorySelect(document.getElementById("productCategory").value);
    showToast("Category created.", "success");
  } catch (err) {
    errEl.textContent = err.message || "Failed to add category.";
  } finally {
    btn.disabled = false;
    btn.textContent = "Add";
  }
});

document.getElementById("categoriesList")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-delete-category]");
  if (!btn) return;
  const catName = btn.dataset.deleteCategory;
  if (!window.confirm(`Delete category "${catName}"? Products already using it will keep their existing value.`)) return;
  try {
    await CategoryAPI.delete(catName);
    await loadCategories();
    renderCategoriesModalList();
    renderAll();
    showToast("Category deleted.", "success");
  } catch (err) {
    showToast(err.message || "Failed to delete category.", "error");
  }
});

/* ================= VOICE MESSAGE MODAL & LIST ================= */
const voiceState = {
  topic: "General Note",
  isRecording: false,
  elapsedSeconds: 0,
  recordedBlob: null,
  previewUrl: "",
  mimeType: "audio/webm",
  actionType: "none",
  manualOverride: false,
  mediaRecorder: null,
  stream: null,
  chunks: [],
  timer: null,
  recognition: null,
  finalTranscript: "",
};

function formatVoiceDuration(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

function stopVoiceTracks() {
  if (voiceState.timer) {
    clearInterval(voiceState.timer);
    voiceState.timer = null;
  }
  if (voiceState.recognition) {
    try {
      voiceState.recognition.stop();
    } catch {}
    voiceState.recognition = null;
  }
  if (voiceState.stream) {
    voiceState.stream.getTracks().forEach((t) => t.stop());
    voiceState.stream = null;
  }
}

function updateVoiceActionUI() {
  const fields = document.getElementById("voiceActionFields");
  const bill = document.getElementById("voiceActionBill");
  const sendBtn = document.getElementById("voiceSendBtn");
  const titleEl = document.getElementById("voiceActionTitle");

  document.querySelectorAll("#voiceActionPills .voice-topic-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.action === voiceState.actionType);
  });
  document.querySelectorAll("#voiceTopicPills .voice-topic-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.topic === voiceState.topic);
  });

  titleEl.textContent =
    voiceState.actionType !== "none" ? "⚡ Detected Inventory Action" : "Inventory Action (Optional)";
  fields.classList.toggle("hidden", voiceState.actionType === "none");

  const pid = document.getElementById("voiceActionProduct").value;
  const qty = Number(document.getElementById("voiceActionQuantity").value) || 0;
  const prod = state.products.find((p) => p.id === pid);

  if (voiceState.actionType === "reorder" && prod && qty > 0) {
    bill.classList.remove("hidden");
    bill.innerHTML = `Estimated Reorder Bill: <strong>₹${(qty * (prod.costPrice || 0)).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong> (₹${prod.costPrice} / unit)`;
  } else {
    bill.classList.add("hidden");
  }

  sendBtn.disabled = !voiceState.recordedBlob || voiceState.isRecording;
  sendBtn.textContent =
    voiceState.actionType === "sale"
      ? "Send & Mark Sold"
      : voiceState.actionType === "reorder"
        ? "Send & Place Reorder"
        : "Send Voice Message";
}

function resetVoiceModal() {
  stopVoiceTracks();
  if (voiceState.previewUrl) {
    URL.revokeObjectURL(voiceState.previewUrl);
    voiceState.previewUrl = "";
  }
  voiceState.isRecording = false;
  voiceState.elapsedSeconds = 0;
  voiceState.recordedBlob = null;
  voiceState.actionType = "none";
  voiceState.manualOverride = false;
  voiceState.finalTranscript = "";

  document.getElementById("voiceRecordControls").classList.remove("hidden");
  document.getElementById("voicePreviewBox").classList.add("hidden");
  document.getElementById("voiceRecordCircleBtn").classList.remove("recording");
  document.getElementById("voiceRecordIcon").textContent = "🎤";
  document.getElementById("voiceTimer").textContent = "00:00 / 01:00";
  document.getElementById("voiceStatusLabel").textContent = "Tap the microphone to start recording";
  document.getElementById("voiceMicError").classList.add("hidden");
  document.getElementById("voiceTranscriptGroup").classList.add("hidden");
  document.getElementById("voiceTranscript").value = "";
  document.getElementById("voiceActionCard").classList.add("hidden");
  document.getElementById("voiceActionError").classList.add("hidden");
  updateVoiceActionUI();
}

function openVoiceModal() {
  voiceState.topic = "General Note";
  const select = document.getElementById("voiceActionProduct");
  select.innerHTML =
    `<option value="">-- Select a product --</option>` +
    state.products
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${p.stock} in stock)</option>`)
      .join("");
  document.getElementById("voiceActionQuantity").value = "1";
  resetVoiceModal();
  openModal("voiceMessageModal");
}

document.getElementById("openVoiceModalBtn")?.addEventListener("click", openVoiceModal);
document.getElementById("voicePanelRecordBtn")?.addEventListener("click", openVoiceModal);
document.getElementById("voiceRerecordBtn")?.addEventListener("click", resetVoiceModal);

document.getElementById("voiceTopicPills")?.addEventListener("click", (e) => {
  const pill = e.target.closest("[data-topic]");
  if (!pill || voiceState.isRecording) return;
  voiceState.topic = pill.dataset.topic;
  if (voiceState.topic === "Sale Update" && voiceState.actionType === "none") voiceState.actionType = "sale";
  else if (voiceState.topic === "Reorder Request" && voiceState.actionType === "none") voiceState.actionType = "reorder";
  updateVoiceActionUI();
});

document.getElementById("voiceActionPills")?.addEventListener("click", (e) => {
  const pill = e.target.closest("[data-action]");
  if (!pill) return;
  voiceState.manualOverride = true;
  voiceState.actionType = pill.dataset.action;
  if (voiceState.actionType === "sale") voiceState.topic = "Sale Update";
  else if (voiceState.actionType === "reorder") voiceState.topic = "Reorder Request";
  document.getElementById("voiceActionError").classList.add("hidden");
  updateVoiceActionUI();
});

document.getElementById("voiceActionProduct")?.addEventListener("change", () => {
  voiceState.manualOverride = true;
  updateVoiceActionUI();
});
document.getElementById("voiceActionQuantity")?.addEventListener("input", () => {
  voiceState.manualOverride = true;
  updateVoiceActionUI();
});

document.getElementById("voiceTranscript")?.addEventListener("input", (e) => {
  if (voiceState.manualOverride || !e.target.value.trim()) return;
  const parsed = parseVoiceCommand(e.target.value, state.products, voiceState.topic);
  if (parsed.actionType !== "none") {
    voiceState.actionType = parsed.actionType;
    voiceState.topic = parsed.actionType === "sale" ? "Sale Update" : "Reorder Request";
  }
  if (parsed.productId) document.getElementById("voiceActionProduct").value = parsed.productId;
  if (parsed.quantity > 0) document.getElementById("voiceActionQuantity").value = String(parsed.quantity);
  updateVoiceActionUI();
});

document.getElementById("voiceRecordCircleBtn")?.addEventListener("click", async () => {
  if (voiceState.isRecording) {
    if (voiceState.mediaRecorder && voiceState.mediaRecorder.state !== "inactive") {
      voiceState.mediaRecorder.stop();
    }
    stopVoiceTracks();
    voiceState.isRecording = false;
    return;
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    const errEl = document.getElementById("voiceMicError");
    errEl.textContent = "Voice recording is not supported in this browser.";
    errEl.classList.remove("hidden");
    return;
  }

  resetVoiceModal();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    voiceState.stream = stream;
    const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    const mime = (typeof MediaRecorder !== "undefined" && candidates.find((t) => MediaRecorder.isTypeSupported(t))) || "";
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    voiceState.mimeType = recorder.mimeType || mime || "audio/webm";
    voiceState.chunks = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data?.size > 0) voiceState.chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(voiceState.chunks, { type: voiceState.mimeType });
      if (blob.size > 0) {
        voiceState.recordedBlob = blob;
        voiceState.previewUrl = URL.createObjectURL(blob);
        document.getElementById("voiceRecordControls").classList.add("hidden");
        document.getElementById("voicePreviewBox").classList.remove("hidden");
        document.getElementById("voicePreviewReady").textContent =
          `Recorded (${formatVoiceDuration(Math.max(1, voiceState.elapsedSeconds))})`;
        document.getElementById("voicePreviewAudio").src = voiceState.previewUrl;
        document.getElementById("voiceActionCard").classList.remove("hidden");
      }
      stopVoiceTracks();
      voiceState.isRecording = false;
      updateVoiceActionUI();
    };

    voiceState.mediaRecorder = recorder;
    recorder.start(250);
    voiceState.isRecording = true;
    document.getElementById("voiceRecordCircleBtn").classList.add("recording");
    document.getElementById("voiceRecordIcon").textContent = "■";
    document.getElementById("voiceStatusLabel").textContent =
      "Listening... Tap the square button when you finish speaking.";
    document.getElementById("voiceTranscriptGroup").classList.remove("hidden");

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (event) => {
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const piece = event.results[i][0].transcript;
            if (event.results[i].isFinal) voiceState.finalTranscript += `${piece} `;
            else interim += piece;
          }
          const txtEl = document.getElementById("voiceTranscript");
          txtEl.value = `${voiceState.finalTranscript}${interim}`.trim();
          txtEl.dispatchEvent(new Event("input"));
        };
        rec.start();
        voiceState.recognition = rec;
      } catch {}
    }

    const startedAt = Date.now();
    voiceState.timer = setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      voiceState.elapsedSeconds = secs;
      document.getElementById("voiceTimer").textContent = `${formatVoiceDuration(secs)} / 01:00`;
      if (secs >= 60 && voiceState.mediaRecorder?.state !== "inactive") {
        voiceState.mediaRecorder.stop();
      }
    }, 250);
  } catch (err) {
    stopVoiceTracks();
    const errEl = document.getElementById("voiceMicError");
    errEl.textContent = err?.message || "Could not start microphone recording.";
    errEl.classList.remove("hidden");
  }
});

document.getElementById("voiceForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!voiceState.recordedBlob) return;

  const pid = document.getElementById("voiceActionProduct").value;
  const qty = Number(document.getElementById("voiceActionQuantity").value) || 0;
  const prod = state.products.find((p) => p.id === pid);
  const errEl = document.getElementById("voiceActionError");
  errEl.classList.add("hidden");

  if (voiceState.actionType !== "none") {
    if (!prod) {
      errEl.textContent = "Please select which product to update.";
      errEl.classList.remove("hidden");
      return;
    }
    if (qty <= 0) {
      errEl.textContent = "Please enter a quantity greater than 0.";
      errEl.classList.remove("hidden");
      return;
    }
    if (voiceState.actionType === "sale" && qty > prod.stock) {
      errEl.textContent = `Only ${prod.stock} unit(s) left in stock.`;
      errEl.classList.remove("hidden");
      return;
    }
  }

  const sendBtn = document.getElementById("voiceSendBtn");
  sendBtn.disabled = true;
  sendBtn.textContent = "Processing...";
  try {
    const audioData = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(voiceState.recordedBlob);
    });

    let actionSummary = "";
    let status = "New";
    let createdSaleId = null;
    let createdReorderId = null;
    const transcript = document.getElementById("voiceTranscript").value.trim();

    if (voiceState.actionType === "sale") {
      const saleRes = await SaleAPI.record({ productId: prod.id, quantity: qty, date: getTodayDate() });
      createdSaleId = saleRes.data._id || saleRes.data.id;
      actionSummary = `Marked ${qty} × ${prod.name} as Sold`;
      status = "Reviewed";
    } else if (voiceState.actionType === "reorder") {
      const reorderRes = await ReorderAPI.place({
        productId: prod.id,
        quantity: qty,
        unitPrice: Number(prod.costPrice) || 0,
        dealer: prod.dealer || "",
        expectedDate: addDaysToDate(getTodayDate(), randomInt(1, 7)),
        notes: transcript || "Placed via voice command",
      });
      createdReorderId = reorderRes.data._id || reorderRes.data.id;
      actionSummary = `Reordered ${qty} × ${prod.name}`;
      status = "Reviewed";
    }

    await VoiceMessageAPI.create({
      senderName: currentUser?.name || "Store User",
      category: voiceState.topic,
      audioData,
      mimeType: voiceState.mimeType,
      durationSeconds: Math.max(1, voiceState.elapsedSeconds),
      transcript,
      actionType: voiceState.actionType,
      actionSummary,
      status,
    });

    await loadStoreData();
    closeModal("voiceMessageModal");
    if (createdSaleId) {
      showToast(`${actionSummary} & saved voice note.`, "success", {
        actionLabel: "Undo Sale",
        onAction: () => undoSale(createdSaleId),
      });
    } else if (createdReorderId) {
      showToast(`${actionSummary} & saved voice note.`, "success", {
        actionLabel: "Undo Reorder",
        onAction: () => undoReorder(createdReorderId),
      });
    } else {
      showToast("Voice message recorded and saved.", "success");
    }
  } catch (err) {
    showToast(err.message || "Failed to send voice message.", "error");
  } finally {
    sendBtn.disabled = false;
  }
});

document.getElementById("voiceMessagesList")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-voice-action]");
  if (!btn) return;
  const msg = state.voiceMessages.find((m) => m.id === btn.dataset.id);
  if (!msg) return;

  if (btn.dataset.voiceAction === "toggle") {
    const nextStatus = msg.status === "Reviewed" ? "New" : "Reviewed";
    try {
      await VoiceMessageAPI.update(msg.id, { status: nextStatus });
      await loadVoiceMessages();
      renderAll();
      showToast(`Marked as ${nextStatus}.`, "success");
    } catch (err) {
      showToast(err.message || "Failed to update voice message.", "error");
    }
  } else if (btn.dataset.voiceAction === "delete") {
    if (!window.confirm("Delete this voice message permanently?")) return;
    try {
      await VoiceMessageAPI.delete(msg.id);
      await loadVoiceMessages();
      renderAll();
      showToast("Voice message deleted.", "success");
    } catch (err) {
      showToast(err.message || "Failed to delete voice message.", "error");
    }
  }
});

/* ================= STORES & MPIN MODALS ================= */
async function selectStore(storeId) {
  const chosen = state.stores.find((s) => s.id === storeId);
  if (!chosen) return;
  if (storeId === state.activeStoreId && !isActiveStoreLocked()) return;

  if (chosen.hasMpin) {
    setStoreToken(chosen.id, "");
    openMpinModal(chosen, true);
    renderStoreSwitcher();
    return;
  }

  clearAllStoreTokens();
  setActiveStoreId(chosen.id);
  state.activeStoreId = chosen.id;
  state.categoryFilter = "all";
  await loadStoreData();
  showToast(`Switched to "${chosen.name}".`, "success");
}

document.getElementById("storeSwitcherSelect")?.addEventListener("change", (e) => {
  selectStore(e.target.value);
});

document.getElementById("lockStoreBtn")?.addEventListener("click", () => {
  const active = getActiveStore();
  if (!active || !active.hasMpin) return;
  setStoreToken(active.id, "");
  clearStoreData();
  openMpinModal(active, false);
  showToast(`"${active.name}" locked.`, "success");
});

document.getElementById("unlockStorePromptBtn")?.addEventListener("click", () => {
  const active = getActiveStore();
  if (active) openMpinModal(active, false);
});

document.getElementById("switchStoreFromLockedBtn")?.addEventListener("click", openStoresModal);
document.getElementById("manageStoresBtn")?.addEventListener("click", openStoresModal);

function renderStoresList() {
  const listEl = document.getElementById("storesList");
  if (!listEl) return;
  listEl.innerHTML = state.stores
    .map((store) => {
      const isActive = store.id === state.activeStoreId;
      return `
        <li class="store-row-wrap ${isActive ? "active" : ""}" data-store-id="${escapeHtml(store.id)}">
          <div class="store-row">
            <div class="store-row-info">
              <div class="store-row-title">
                <span>${escapeHtml(store.name)}</span>
                ${isActive ? `<span class="badge badge-healthy">Active</span>` : ""}
                ${store.hasMpin ? `<span class="badge badge-mpin">🔒 MPIN</span>` : ""}
              </div>
              ${store.location ? `<span class="store-row-location">${escapeHtml(store.location)}</span>` : ""}
            </div>
            <div class="row-actions">
              ${!isActive ? `<button type="button" class="btn btn-primary btn-sm" data-store-cmd="switch" data-id="${escapeHtml(store.id)}">Switch</button>` : ""}
              <button type="button" class="btn btn-ghost btn-sm" data-store-cmd="mpin" data-id="${escapeHtml(store.id)}">🔑 ${store.hasMpin ? "MPIN" : "Set MPIN"}</button>
              <button type="button" class="btn-icon-sm primary" title="Rename store" data-store-cmd="rename" data-id="${escapeHtml(store.id)}">&#9998;</button>
              ${state.stores.length > 1 ? `<button type="button" class="btn-icon-sm danger" title="Delete store" data-store-cmd="delete" data-id="${escapeHtml(store.id)}">&#128465;</button>` : ""}
            </div>
          </div>
        </li>
      `;
    })
    .join("");
}

function openStoresModal() {
  document.getElementById("newStoreName").value = "";
  document.getElementById("newStoreLocation").value = "";
  document.getElementById("newStoreMpin").value = "";
  document.getElementById("createStoreError").textContent = "";
  renderStoresList();
  openModal("storesModal");
}

document.getElementById("toggleNewStoreMpin")?.addEventListener("click", () => {
  const inp = document.getElementById("newStoreMpin");
  const btn = document.getElementById("toggleNewStoreMpin");
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  btn.textContent = show ? "🙈" : "👁️";
});

document.getElementById("newStoreMpin")?.addEventListener("input", (e) => {
  e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6);
});

document.getElementById("createStoreForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("newStoreName").value.trim();
  const location = document.getElementById("newStoreLocation").value.trim();
  const mpin = document.getElementById("newStoreMpin").value.trim();
  const errEl = document.getElementById("createStoreError");
  errEl.textContent = "";

  if (!name) {
    errEl.textContent = "Store name is required.";
    return;
  }
  if (mpin && !/^\d{4,6}$/.test(mpin)) {
    errEl.textContent = "Store MPIN must be 4 to 6 numeric digits.";
    return;
  }

  const btn = document.getElementById("createStoreBtn");
  btn.disabled = true;
  btn.textContent = "Creating...";
  try {
    const res = await StoreAPI.create({ name, location, ...(mpin ? { mpin } : {}) });
    const newStore = { ...res.data, id: res.data._id || res.data.id };
    clearAllStoreTokens();
    if (res.storeToken) setStoreToken(newStore.id, res.storeToken);
    setActiveStoreId(newStore.id);
    state.activeStoreId = newStore.id;
    state.categoryFilter = "all";
    document.getElementById("newStoreName").value = "";
    document.getElementById("newStoreLocation").value = "";
    document.getElementById("newStoreMpin").value = "";
    await loadStores();
    await loadStoreData();
    renderStoresList();
    showToast(
      mpin ? `Store "${name}" created with its own MPIN.` : `Store "${name}" created and selected.`,
      "success"
    );
  } catch (err) {
    errEl.textContent = err.message || "Failed to create store.";
  } finally {
    btn.disabled = false;
    btn.textContent = "+ Add Store";
  }
});

document.getElementById("storesList")?.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-store-cmd]");
  if (!btn) return;
  const cmd = btn.dataset.storeCmd;
  const store = state.stores.find((s) => s.id === btn.dataset.id);
  if (!store) return;

  if (cmd === "switch") {
    closeModal("storesModal");
    await selectStore(store.id);
  } else if (cmd === "rename") {
    const nextName = window.prompt("Enter new store name:", store.name);
    if (nextName === null || !nextName.trim()) return;
    try {
      await StoreAPI.update(store.id, { name: nextName.trim(), location: store.location || "" });
      await loadStores();
      renderStoresList();
      showToast("Store updated.", "success");
    } catch (err) {
      showToast(err.message || "Failed to update store.", "error");
    }
  } else if (cmd === "mpin") {
    let currentMpin = "";
    if (store.hasMpin) {
      currentMpin = window.prompt(`Enter current MPIN for "${store.name}" (or cancel):`) || "";
      if (!currentMpin) return;
    }
    const newMpin = window.prompt(
      store.hasMpin
        ? `Enter new 4-6 digit MPIN for "${store.name}" (leave blank to remove MPIN):`
        : `Set a unique 4-6 digit MPIN for "${store.name}":`
    );
    if (newMpin === null) return;
    const cleaned = newMpin.trim();
    try {
      if (store.hasMpin && cleaned === "") {
        await StoreAPI.updateMpin(store.id, { currentMpin, removeMpin: true });
        setStoreToken(store.id, "");
        showToast(`MPIN removed from "${store.name}".`, "success");
      } else {
        const res = await StoreAPI.updateMpin(store.id, {
          ...(store.hasMpin ? { currentMpin } : {}),
          newMpin: cleaned,
        });
        if (res.storeToken) setStoreToken(store.id, res.storeToken);
        showToast(`Unique MPIN saved for "${store.name}".`, "success");
      }
      await loadStores();
      renderStoresList();
      renderAll();
    } catch (err) {
      showToast(err.message || "Failed to update store MPIN.", "error");
    }
  } else if (cmd === "delete") {
    if (!window.confirm(`Delete "${store.name}"? All inventory in this store will be removed.`)) return;
    try {
      await StoreAPI.delete(store.id);
      setStoreToken(store.id, "");
      if (store.id === state.activeStoreId) {
        setActiveStoreId("");
        state.activeStoreId = "";
      }
      const { active } = await loadStores();
      if (active) {
        if (active.hasMpin && !getStoreToken(active.id)) {
          clearStoreData();
          openMpinModal(active, false);
        } else {
          await loadStoreData();
        }
      }
      renderStoresList();
      showToast(`Store "${store.name}" deleted.`, "success");
    } catch (err) {
      showToast(err.message || "Failed to delete store.", "error");
    }
  }
});

function openMpinModal(store, canCancel = false) {
  state.mpinPromptStore = store;
  state.mpinCanCancel = canCancel;
  document.getElementById("storeMpinDesc").innerHTML =
    `<strong>${escapeHtml(store.name)}</strong> is protected by its own MPIN. Enter this store's 4&ndash;6 digit MPIN to view or manage its inventory.`;
  document.getElementById("unlockStoreMpinInput").value = "";
  document.getElementById("unlockMpinError").textContent = "";
  document.getElementById("storeMpinCloseBtn").classList.toggle("hidden", !canCancel);
  document.getElementById("mpinCancelBtn").classList.toggle("hidden", !canCancel);
  openModal("storeMpinModal");
  setTimeout(() => document.getElementById("unlockStoreMpinInput")?.focus(), 50);
}

function cancelMpinModal() {
  state.mpinPromptStore = null;
  closeModal("storeMpinModal");
  renderStoreSwitcher();
}

document.getElementById("storeMpinCloseBtn")?.addEventListener("click", cancelMpinModal);
document.getElementById("mpinCancelBtn")?.addEventListener("click", cancelMpinModal);
document.getElementById("mpinSwitchStoreBtn")?.addEventListener("click", () => {
  closeModal("storeMpinModal");
  openStoresModal();
});

document.getElementById("toggleUnlockMpin")?.addEventListener("click", () => {
  const inp = document.getElementById("unlockStoreMpinInput");
  const btn = document.getElementById("toggleUnlockMpin");
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  btn.textContent = show ? "🙈" : "👁️";
});

document.getElementById("unlockStoreMpinInput")?.addEventListener("input", (e) => {
  e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6);
});

document.getElementById("storeMpinForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.mpinPromptStore) return;
  const mpin = document.getElementById("unlockStoreMpinInput").value.trim();
  const errEl = document.getElementById("unlockMpinError");
  errEl.textContent = "";
  if (!/^\d{4,6}$/.test(mpin)) {
    errEl.textContent = "Enter the 4 to 6 digit numeric MPIN.";
    return;
  }
  const btn = document.getElementById("unlockMpinSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Verifying...";
  try {
    const store = state.mpinPromptStore;
    const res = await StoreAPI.verifyMpin(store.id, mpin);
    clearAllStoreTokens();
    setStoreToken(store.id, res.storeToken);
    setActiveStoreId(store.id);
    state.activeStoreId = store.id;
    state.mpinPromptStore = null;
    closeModal("storeMpinModal");
    await loadStoreData();
    showToast(`Unlocked "${store.name}".`, "success");
  } catch (err) {
    errEl.textContent = err.message || "Incorrect MPIN. Please try again.";
  } finally {
    btn.disabled = false;
    btn.textContent = "Unlock Store";
  }
});

/* ================= BOOTSTRAP ================= */
(async function init() {
  renderUserInfo();
  document.getElementById("dailySalesDate").value = state.dailySalesDate;
  const { active } = await loadStores();
  if (active) {
    if (active.hasMpin && !getStoreToken(active.id)) {
      clearStoreData();
      openMpinModal(active, false);
    } else {
      await loadStoreData();
    }
  }
  fetchInrToUsdRate().then((rate) => {
    state.usdRate = rate;
    renderDashboardView(getProductsWithForecast());
  });
})();
