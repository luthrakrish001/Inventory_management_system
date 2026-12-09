import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  CategoryAPI,
  clearAllStoreTokens,
  getActiveStoreId,
  getStoreToken,
  ProductAPI,
  ReorderAPI,
  SaleAPI,
  setActiveStoreId,
  setStoreToken,
  StoreAPI,
  VoiceMessageAPI,
} from "../services/api";
import {
  addDaysToDate,
  calculateTotalInventoryValue,
  fetchInrToUsdRate,
  formatDateForDisplay,
  getDailySalesSummary,
  getInitials,
  getProductForecast,
  getSoldProductsSummary,
  getTodayDate,
  getTopSellingProducts,
  randomInt,
} from "../utils/inventory";
import ThemeToggleButton from "../components/ThemeToggleButton";
import ProductModal from "../components/modals/ProductModal";
import SaleModal from "../components/modals/SaleModal";
import ReorderModal from "../components/modals/ReorderModal";
import CategoriesModal from "../components/modals/CategoriesModal";
import VoiceMessageModal from "../components/modals/VoiceMessageModal";
import StoresModal from "../components/modals/StoresModal";
import StoreMpinModal from "../components/modals/StoreMpinModal";

function ProductThumb({ product }) {
  if (product.image) {
    return <img src={product.image} alt={product.name} className="product-thumb" />;
  }
  return <div className="product-thumb-placeholder">{getInitials(product.name)}</div>;
}

function getSupplierSummary(product) {
  if (Array.isArray(product.suppliers) && product.suppliers.length > 0) {
    return product.suppliers.map((s) => s.name).join(", ");
  }
  return product.dealer || "";
}

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [activeSection, setActiveSection] = useState("dashboard");
  const [stores, setStores] = useState([]);
  const [activeStoreId, setActiveStoreState] = useState(getActiveStoreId);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [sales, setSales] = useState([]);
  const [voiceMessages, setVoiceMessages] = useState([]);

  // Filters & sorting
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [dailySalesDate, setDailySalesDate] = useState(getTodayDate);

  // USD conversion
  const [usdRate, setUsdRate] = useState(undefined); // undefined=loading, null=unavailable, number=rate

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [reorderTarget, setReorderTarget] = useState(null);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [storesModalOpen, setStoresModalOpen] = useState(false);
  const [mpinPromptStore, setMpinPromptStore] = useState(null);
  const [unlockTick, setUnlockTick] = useState(0);
  const [quickSellingId, setQuickSellingId] = useState(null);

  useEffect(() => {
    document.body.className = "";
    document.title = "InventoryPilot | Smart Inventory & Demand Forecasting";
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const res = await CategoryAPI.getAll();
      if (res && res.data) {
        const cats = res.data.map((c) => (typeof c === "string" ? c : c.name));
        setCategories(Array.from(new Set(cats)).sort((a, b) => a.localeCompare(b)));
      }
    } catch (err) {
      console.error("Failed to load categories:", err);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      const res = await ProductAPI.getAll();
      if (res && res.data) {
        setProducts(res.data.map((p) => ({ ...p, id: p._id || p.id })));
      }
    } catch (err) {
      console.error("Failed to load products:", err);
    }
  }, []);

  const loadSales = useCallback(async () => {
    try {
      const res = await SaleAPI.getAll();
      if (res && res.data) {
        setSales(
          res.data.map((s) => ({
            ...s,
            id: s._id || s.id,
            productId: s.productId?._id || s.productId || s.product,
          }))
        );
      }
    } catch (err) {
      console.error("Failed to load sales:", err);
    }
  }, []);

  const loadVoiceMessages = useCallback(async () => {
    try {
      const res = await VoiceMessageAPI.getAll();
      if (res && res.data) {
        setVoiceMessages(res.data.map((m) => ({ ...m, id: m._id || m.id })));
      }
    } catch (err) {
      console.error("Failed to load voice messages:", err);
    }
  }, []);

  const loadStoreData = useCallback(async () => {
    await Promise.all([loadCategories(), loadProducts(), loadSales(), loadVoiceMessages()]);
  }, [loadCategories, loadProducts, loadSales, loadVoiceMessages]);

  const clearStoreData = useCallback(() => {
    setProducts([]);
    setCategories([]);
    setSales([]);
    setVoiceMessages([]);
  }, []);

  const loadStores = useCallback(async () => {
    try {
      const res = await StoreAPI.getAll();
      if (res && res.data) {
        const list = res.data.map((s) => ({ ...s, id: s._id || s.id }));
        setStores(list);
        const savedId = getActiveStoreId();
        const match = list.find((s) => s.id === savedId) || list[0];
        if (match) {
          setActiveStoreId(match.id);
          setActiveStoreState(match.id);
        }
        return { list, active: match || null };
      }
    } catch (err) {
      console.error("Failed to load stores:", err);
    }
    return { list: [], active: null };
  }, []);

  useEffect(() => {
    (async () => {
      const { active } = await loadStores();
      if (active) {
        if (active.hasMpin && !getStoreToken(active.id)) {
          clearStoreData();
          setMpinPromptStore(active);
        } else {
          await loadStoreData();
        }
      }
    })();
    fetchInrToUsdRate().then((rate) => setUsdRate(rate));
  }, [loadStores, loadStoreData, clearStoreData]);

  const activeStore = useMemo(
    () => stores.find((s) => s.id === activeStoreId) || stores[0] || null,
    [stores, activeStoreId]
  );

  const isActiveStoreLocked = useMemo(() => {
    void unlockTick;
    return Boolean(activeStore && activeStore.hasMpin && !getStoreToken(activeStore.id));
  }, [activeStore, unlockTick]);

  const activateAndLoadStore = async (store) => {
    setActiveStoreId(store.id);
    setActiveStoreState(store.id);
    setCategoryFilter("all");
    setEditingProduct(null);
    setReorderTarget(null);
    await loadStoreData();
  };

  const handleSelectStore = async (storeId) => {
    if (!storeId) return;
    const chosen = stores.find((s) => s.id === storeId);
    if (!chosen) return;

    if (storeId === activeStoreId && !isActiveStoreLocked) return;

    // Always require MPIN before switching to an MPIN-protected store
    if (chosen.hasMpin) {
      setStoreToken(chosen.id, "");
      setUnlockTick((t) => t + 1);
      setMpinPromptStore(chosen);
      return;
    }

    clearAllStoreTokens();
    setUnlockTick((t) => t + 1);
    await activateAndLoadStore(chosen);
    showToast(`Switched to "${chosen.name}".`, "success");
  };

  const handleVerifyStoreMpin = async (store, mpin) => {
    const res = await StoreAPI.verifyMpin(store.id, mpin);
    if (!res || !res.storeToken) {
      throw new Error(res?.error || "MPIN verification failed");
    }
    clearAllStoreTokens();
    setStoreToken(store.id, res.storeToken);
    setUnlockTick((t) => t + 1);
    setMpinPromptStore(null);
    await activateAndLoadStore(store);
    showToast(`Unlocked "${store.name}".`, "success");
  };

  const handleLockActiveStore = () => {
    if (!activeStore || !activeStore.hasMpin) return;
    setStoreToken(activeStore.id, "");
    setUnlockTick((t) => t + 1);
    clearStoreData();
    setMpinPromptStore(activeStore);
    showToast(`"${activeStore.name}" locked.`, "success");
  };

  const handleCreateStore = async ({ name, location, mpin }) => {
    const res = await StoreAPI.create({ name, location, mpin });
    if (!res || !res.data) throw new Error(res?.error || "Failed to create store");
    const newStore = { ...res.data, id: res.data._id || res.data.id };
    clearAllStoreTokens();
    if (res.storeToken) {
      setStoreToken(newStore.id, res.storeToken);
    }
    setUnlockTick((t) => t + 1);
    setActiveStoreId(newStore.id);
    setActiveStoreState(newStore.id);
    setCategoryFilter("all");
    await loadStores();
    await loadStoreData();
  };

  const handleRenameStore = async (storeId, updates) => {
    const res = await StoreAPI.update(storeId, updates);
    if (!res || !res.data) throw new Error(res?.error || "Failed to update store");
    await loadStores();
  };

  const handleUpdateStoreMpin = async (storeId, payload) => {
    const res = await StoreAPI.updateMpin(storeId, payload);
    if (!res || !res.success) throw new Error(res?.error || "Failed to update store MPIN");
    if (payload.removeMpin) {
      setStoreToken(storeId, "");
    } else if (res.storeToken) {
      setStoreToken(storeId, res.storeToken);
    }
    setUnlockTick((t) => t + 1);
    await loadStores();
  };

  const handleDeleteStore = async (storeId) => {
    const res = await StoreAPI.delete(storeId);
    if (!res || !res.success) throw new Error(res?.error || "Failed to delete store");
    setStoreToken(storeId, "");
    if (storeId === activeStoreId) {
      setActiveStoreId("");
      setActiveStoreState("");
    }
    const { active } = await loadStores();
    if (active) {
      if (active.hasMpin && !getStoreToken(active.id)) {
        clearStoreData();
        setMpinPromptStore(active);
      } else {
        await loadStoreData();
      }
    }
  };

  // Reset categoryFilter if the selected category was deleted
  useEffect(() => {
    if (categoryFilter !== "all" && !categories.includes(categoryFilter)) {
      setCategoryFilter("all");
    }
  }, [categories, categoryFilter]);

  // Derived data
  const productsWithForecast = useMemo(
    () =>
      products.map((product) => ({
        ...product,
        forecast: getProductForecast(product, sales),
      })),
    [products, sales]
  );

  const visibleProducts = useMemo(() => {
    let list = productsWithForecast;
    const term = searchTerm.trim().toLowerCase();
    if (term) {
      list = list.filter((p) => p.name.toLowerCase().includes(term));
    }
    if (categoryFilter !== "all") {
      list = list.filter((p) => p.category === categoryFilter);
    }
    if (statusFilter !== "all") {
      list = list.filter((p) => p.forecast.status === statusFilter);
    }

    return [...list].sort((a, b) => {
      switch (sortBy) {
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
  }, [productsWithForecast, searchTerm, categoryFilter, statusFilter, sortBy]);

  const healthyCount = useMemo(
    () => productsWithForecast.filter((p) => p.forecast.status === "healthy").length,
    [productsWithForecast]
  );

  const needsReorderProducts = useMemo(
    () =>
      productsWithForecast
        .filter((p) => p.forecast.status === "reorder")
        .sort((a, b) => a.stock - b.stock),
    [productsWithForecast]
  );

  const totalInventoryValue = useMemo(
    () => calculateTotalInventoryValue(products),
    [products]
  );

  const usdSubtext =
    usdRate === undefined
      ? "Fetching live USD rate…"
      : usdRate === null
        ? "USD rate unavailable right now"
        : `≈ $${(totalInventoryValue * usdRate).toFixed(2)} USD`;

  const topSellingProducts = useMemo(
    () => getTopSellingProducts(products, sales),
    [products, sales]
  );

  const soldSummary = useMemo(
    () => getSoldProductsSummary(products, sales),
    [products, sales]
  );

  const dailySummary = useMemo(
    () => getDailySalesSummary(products, sales, dailySalesDate || getTodayDate()),
    [products, sales, dailySalesDate]
  );

  const todayDateStr = getTodayDate();
  const todaySummary = useMemo(
    () => getDailySalesSummary(products, sales, todayDateStr),
    [products, sales, todayDateStr]
  );

  // Handlers
  const handleSaveProduct = async (values, imageData, currentEditing) => {
    const payload = {
      name: values.name.trim(),
      category: values.category.trim(),
      costPrice: Number(values.costPrice),
      sellingPrice: Number(values.sellingPrice),
      stock: Number(values.stock),
      leadTime: Number(values.leadTime),
      safetyStock: Number(values.safetyStock),
      dealer: values.dealer ? values.dealer.trim() : "",
      suppliers: Array.isArray(values.suppliers) ? values.suppliers : [],
      ...(currentEditing
        ? imageData !== null
          ? { image: imageData }
          : {}
        : { image: imageData || "" }),
    };

    if (currentEditing) {
      const res = await ProductAPI.update(currentEditing.id, payload);
      if (!res || !res.data) throw new Error(res?.error || "Failed to update product");
      await loadProducts();
      showToast("Product updated.", "success");
    } else {
      const res = await ProductAPI.create(payload);
      if (!res || !res.data) throw new Error(res?.error || "Failed to create product");
      await loadProducts();
      showToast("Product saved.", "success");
    }
  };

  const handleDeleteProduct = async (product) => {
    if (
      !window.confirm(
        `Delete "${product.name}"? This will permanently remove it from the database.`
      )
    ) {
      return;
    }
    try {
      const res = await ProductAPI.delete(product.id);
      if (!res || !res.success) throw new Error(res?.error || "Failed to delete product");
      await Promise.all([loadProducts(), loadSales()]);
      showToast("Product deleted.", "success");
    } catch (err) {
      showToast(err.message || "Failed to delete product.", "error");
    }
  };

  const undoSale = async (saleId) => {
    try {
      const res = await SaleAPI.delete(saleId);
      if (!res || !res.success) throw new Error(res?.error || "Failed to undo sale");
      await Promise.all([loadSales(), loadProducts()]);
      showToast("Sale undone — stock restored.", "success");
    } catch (err) {
      showToast(err.message || "Could not undo sale.", "error");
    }
  };

  const undoReorder = async (reorderId) => {
    try {
      const res = await ReorderAPI.delete(reorderId, true);
      if (!res || !res.success) throw new Error(res?.error || "Failed to undo reorder");
      await loadProducts();
      showToast("Reorder undone — stock reverted.", "success");
    } catch (err) {
      showToast(err.message || "Could not undo reorder.", "error");
    }
  };

  const handleQuickSellOne = async (product) => {
    if (quickSellingId || product.stock <= 0) return;
    setQuickSellingId(product.id);
    try {
      const res = await SaleAPI.record({
        productId: product.id,
        quantity: 1,
        date: getTodayDate(),
      });
      if (!res || !res.data) throw new Error(res?.error || "Failed to record sale");
      await Promise.all([loadSales(), loadProducts()]);
      const saleId = res.data._id || res.data.id;
      showToast(`Sold 1 × ${product.name}.`, "success", {
        actionLabel: "Undo",
        onAction: () => undoSale(saleId),
      });
    } catch (err) {
      showToast(err.message || "Failed to record sale.", "error");
    } finally {
      setQuickSellingId(null);
    }
  };

  const handleRecordSale = async (values) => {
    const res = await SaleAPI.record({
      productId: values.productId,
      quantity: Number(values.quantity),
      date: values.date || getTodayDate(),
    });
    if (!res || !res.data) throw new Error(res?.error || "Failed to record sale");
    await Promise.all([loadSales(), loadProducts()]);
    const saleId = res.data._id || res.data.id;
    showToast("Sale recorded — stock updated.", "success", {
      actionLabel: "Undo",
      onAction: () => undoSale(saleId),
    });
  };

  const handlePlaceReorder = async (productId, values) => {
    const res = await ReorderAPI.place({
      productId,
      quantity: Number(values.quantity),
      unitPrice: Number(values.unitPrice),
      dealer: (values.dealer || "").trim(),
      expectedDate: values.expectedDate || "",
      notes: (values.notes || "").trim(),
    });
    if (!res || !res.data) throw new Error(res?.error || "Failed to place reorder");
    await loadProducts();
    const reorderId = res.data._id || res.data.id;
    const totalBill = res.data.quantity * res.data.unitPrice;
    const fromText = res.data.dealer ? ` from ${res.data.dealer}` : "";
    showToast(
      `Reorder placed${fromText}: ${res.data.quantity} unit(s) restocked, total bill ₹${totalBill.toLocaleString("en-IN", { maximumFractionDigits: 2 })}.`,
      "success",
      {
        actionLabel: "Undo",
        onAction: () => undoReorder(reorderId),
      }
    );
  };

  const handleAddCategory = async (name) => {
    const res = await CategoryAPI.create(name);
    if (!res || !res.data) throw new Error(res?.error || "Failed to create category");
    await loadCategories();
  };

  const handleDeleteCategory = async (name) => {
    const res = await CategoryAPI.delete(name);
    if (!res || !res.success) throw new Error(res?.error || "Failed to delete category");
    await loadCategories();
  };

  const handleSaveVoiceMessage = async ({ voicePayload, action }) => {
    let actionType = "none";
    let actionSummary = "";
    let initialStatus = "New";
    let createdSaleId = null;
    let createdReorderId = null;

    if (action && action.type === "sale") {
      const saleRes = await SaleAPI.record({
        productId: action.product.id,
        quantity: action.quantity,
        date: getTodayDate(),
      });
      if (!saleRes || !saleRes.data) {
        throw new Error(saleRes?.error || "Failed to record sale from voice message");
      }
      createdSaleId = saleRes.data._id || saleRes.data.id;
      actionType = "sale";
      actionSummary = `Marked ${action.quantity} × ${action.product.name} as Sold`;
      initialStatus = "Reviewed";
    } else if (action && action.type === "reorder") {
      const expectedDate = addDaysToDate(getTodayDate(), randomInt(1, 7));
      const reorderRes = await ReorderAPI.place({
        productId: action.product.id,
        quantity: action.quantity,
        unitPrice: Number(action.product.costPrice) || 0,
        dealer: action.product.dealer || "",
        expectedDate,
        notes: voicePayload.transcript || "Placed via voice command",
      });
      if (!reorderRes || !reorderRes.data) {
        throw new Error(reorderRes?.error || "Failed to place reorder from voice message");
      }
      createdReorderId = reorderRes.data._id || reorderRes.data.id;
      actionType = "reorder";
      actionSummary = `Reordered ${action.quantity} × ${action.product.name}`;
      initialStatus = "Reviewed";
    }

    const res = await VoiceMessageAPI.create({
      ...voicePayload,
      actionType,
      actionSummary,
      status: initialStatus,
    });
    if (!res || !res.data) throw new Error(res?.error || "Failed to save voice message");

    await Promise.all([loadVoiceMessages(), loadProducts(), loadSales()]);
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
  };

  const handlePrintSalesData = () => {
    window.print();
  };

  const handlePrintTodaySales = () => {
    setDailySalesDate(getTodayDate());
    setActiveSection("products");
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleToggleVoiceStatus = async (msg) => {
    const nextStatus = msg.status === "Reviewed" ? "New" : "Reviewed";
    try {
      const res = await VoiceMessageAPI.update(msg.id, { status: nextStatus });
      if (!res || !res.data) throw new Error(res?.error || "Failed to update voice message");
      await loadVoiceMessages();
      showToast(`Marked as ${nextStatus}.`, "success");
    } catch (err) {
      showToast(err.message || "Failed to update voice message.", "error");
    }
  };

  const handleDeleteVoiceMessage = async (msg) => {
    if (!window.confirm("Delete this voice message permanently?")) return;
    try {
      const res = await VoiceMessageAPI.delete(msg.id);
      if (!res || !res.success) throw new Error(res?.error || "Failed to delete voice message");
      await loadVoiceMessages();
      showToast("Voice message deleted.", "success");
    } catch (err) {
      showToast(err.message || "Failed to delete voice message.", "error");
    }
  };

  const newVoiceCount = useMemo(
    () => voiceMessages.filter((m) => m.status === "New").length,
    [voiceMessages]
  );

  const handleLogout = () => {
    if (window.confirm("Log out of InventoryPilot?")) {
      logout();
    }
  };

  const highestTopQty = topSellingProducts.length > 0 ? topSellingProducts[0].quantitySold : 0;

  return (
    <div className="dashboard-shell">
      {/* ============ SIDEBAR ============ */}
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">IP</span>
          <span className="brand-name">
            Inventory<strong>Pilot</strong>
          </span>
        </div>

        <div className="sidebar-store-switcher">
          <div className="store-switcher-top">
            <span className="store-switcher-label">Active Store</span>
            <div className="store-switcher-links">
              {activeStore?.hasMpin && !isActiveStoreLocked && (
                <button
                  type="button"
                  className="store-manage-link"
                  onClick={handleLockActiveStore}
                  title="Lock this store"
                >
                  🔒 Lock
                </button>
              )}
              <button
                type="button"
                className="store-manage-link"
                onClick={() => setStoresModalOpen(true)}
                title="Add or manage stores and MPINs"
              >
                + Manage
              </button>
            </div>
          </div>
          <select
            id="storeSwitcherSelect"
            className="store-switcher-select"
            value={activeStoreId || ""}
            onChange={(e) => handleSelectStore(e.target.value)}
            aria-label="Switch store"
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.hasMpin ? `🔒 ${store.name}` : store.name}
              </option>
            ))}
          </select>
        </div>

        <nav className="nav-links">
          <a
            href="#dashboard"
            className={`nav-link ${activeSection === "dashboard" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveSection("dashboard");
            }}
          >
            <span className="nav-icon">&#9635;</span> Dashboard
          </a>
          <a
            href="#products"
            className={`nav-link ${activeSection === "products" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveSection("products");
            }}
          >
            <span className="nav-icon">&#9636;</span> Sold Products
          </a>
          <a
            href="#sales"
            className="nav-link"
            onClick={(e) => {
              e.preventDefault();
              setSaleModalOpen(true);
            }}
          >
            <span className="nav-icon">&#8644;</span> Record Sale
          </a>
          <a
            href="#alerts"
            className={`nav-link ${activeSection === "alerts" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveSection("alerts");
            }}
          >
            <span className="nav-icon">&#9888;</span> Reorder Alerts
          </a>
          <a
            href="#voice"
            className={`nav-link ${activeSection === "voice" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActiveSection("voice");
            }}
          >
            <span className="nav-icon">&#127908;</span> Voice Notes
            {newVoiceCount > 0 && <span className="nav-badge">{newVoiceCount}</span>}
          </a>
        </nav>

        <div className="sidebar-footer"></div>
      </aside>

      {/* ============ MAIN CONTENT ============ */}
      <div className="main-wrapper">
        <header className="topbar">
          <div className="topbar-row-primary">
            <div className="search-box">
              <input
                type="text"
                id="searchInput"
                placeholder="Search products by name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="topbar-account-group">
              <ThemeToggleButton />

              <div className="topbar-user">
                <div className="topbar-avatar" id="topbarAvatar">
                  {getInitials(user?.name)}
                </div>
                <div className="topbar-user-info">
                  <span className="topbar-user-name" id="topbarUserName">
                    {user?.name || "—"}
                  </span>
                  <span className="topbar-user-email" id="topbarUserEmail">
                    {user?.email || "—"}
                  </span>
                </div>
                <button type="button" className="btn-logout" id="logoutBtn" onClick={handleLogout}>
                  Log Out
                </button>
              </div>
            </div>
          </div>

          <div className="topbar-row-secondary">
            <div className="topbar-filters">
              <select
                id="filterStatus"
                className="select-input"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Status</option>
                <option value="healthy">🟢 Healthy</option>
                <option value="reorder">🔴 Needs Reorder</option>
              </select>

              <select
                id="categoryFilter"
                className="select-input"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                id="sortBy"
                className="select-input"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="name">Sort: Name</option>
                <option value="stock">Sort: Stock</option>
                <option value="demand">Sort: Demand</option>
                <option value="reorder">Sort: Reorder Point</option>
              </select>
            </div>

            <div className="topbar-cta-group">
              <button
                type="button"
                id="openVoiceModalBtn"
                className="btn btn-voice"
                onClick={() => setVoiceModalOpen(true)}
                title="Record a short voice message"
              >
                🎤 Voice Message
              </button>
              <button
                type="button"
                id="manageCategoriesBtn"
                className="btn btn-ghost"
                onClick={() => setCategoriesModalOpen(true)}
              >
                Categories
              </button>
              <button
                type="button"
                id="openAddProductBtn"
                className="btn btn-primary"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
              >
                + Add Product
              </button>
            </div>
          </div>
        </header>

        <main className="content">
          {isActiveStoreLocked ? (
            <section className="panel store-locked-panel">
              <div className="store-locked-icon">🔒</div>
              <h2>{activeStore?.name} is Locked</h2>
              <p className="panel-subtitle">
                Enter this store&apos;s MPIN to view its inventory, sales, and voice notes.
              </p>
              <div className="store-locked-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setMpinPromptStore(activeStore)}
                >
                  Enter Store MPIN
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setStoresModalOpen(true)}
                >
                  Switch / Manage Stores
                </button>
              </div>
            </section>
          ) : (
            <>
          {/* ===== DASHBOARD VIEW ===== */}
          {activeSection === "dashboard" && (
            <div id="dashboardView">
              <section className="stats-grid">
                <div className="stat-card">
                  <span className="stat-label">Total Products</span>
                  <span className="stat-value" id="statTotalProducts">
                    {products.length}
                  </span>
                </div>
                <div className="stat-card stat-healthy">
                  <span className="stat-label">Healthy</span>
                  <span className="stat-value" id="statHealthy">
                    {healthyCount}
                  </span>
                </div>
                <div className="stat-card stat-danger">
                  <span className="stat-label">Needs Reorder</span>
                  <span className="stat-value" id="statReorder">
                    {needsReorderProducts.length}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Total Sales Entries</span>
                  <span className="stat-value" id="statTotalSales">
                    {sales.length}
                  </span>
                </div>
                <div className="stat-card stat-card-usd">
                  <span className="stat-label">Inventory Value (Cost)</span>
                  <span className="stat-value" id="statInventoryValue">
                    ₹{totalInventoryValue.toLocaleString("en-IN")}
                  </span>
                  <span className="stat-subvalue" id="statInventoryValueUsd">
                    {usdSubtext}
                  </span>
                </div>
              </section>

              {needsReorderProducts.length > 0 && (
                <section id="alertBanner" className="alert-banner">
                  <span className="alert-icon">&#9888;</span>
                  <span id="alertText">
                    {needsReorderProducts.length} product(s) need reordering:{" "}
                    {needsReorderProducts.map((p) => p.name).join(", ")}
                  </span>
                </section>
              )}

              {/* ===== END-OF-DAY SUMMARY CARD ===== */}
              <section className="panel eod-summary-card" id="eodSummaryCard">
                <div className="eod-header">
                  <div>
                    <span className="eod-eyebrow">
                      End-of-Day Summary{activeStore ? ` · ${activeStore.name}` : ""}
                    </span>
                    <h2>Today&apos;s Closing Snapshot &middot; {formatDateForDisplay(todayDateStr)}</h2>
                  </div>
                  <div className="eod-actions no-print">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setDailySalesDate(todayDateStr);
                        setActiveSection("products");
                      }}
                    >
                      View Daily Sales
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handlePrintTodaySales}
                    >
                      🖨 Print Today&apos;s Sales
                    </button>
                  </div>
                </div>

                <div className="eod-metrics-grid">
                  <div className="eod-metric">
                    <span className="eod-metric-label">Units Sold Today</span>
                    <span className="eod-metric-value mono">{todaySummary.totalItemsSold}</span>
                  </div>
                  <div className="eod-metric">
                    <span className="eod-metric-label">Today&apos;s Revenue</span>
                    <span className="eod-metric-value mono">
                      ₹
                      {todaySummary.totalRevenue.toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="eod-metric eod-metric-success">
                    <span className="eod-metric-label">Today&apos;s Profit</span>
                    <span className="eod-metric-value mono">
                      ₹
                      {todaySummary.totalProfit.toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div
                    className={`eod-metric ${
                      needsReorderProducts.length > 0 ? "eod-metric-danger" : "eod-metric-success"
                    }`}
                  >
                    <span className="eod-metric-label">Low-Stock Items</span>
                    <span className="eod-metric-value mono">{needsReorderProducts.length}</span>
                  </div>
                </div>
              </section>

              <section className="panel top-products-panel">
                <div className="panel-header">
                  <h2>Top Selling Products</h2>
                  <p className="panel-subtitle">
                    Ranked by total units sold across all recorded sales
                  </p>
                </div>

                {topSellingProducts.length === 0 ? (
                  <p id="topProductsEmpty" className="empty-state">
                    No sales recorded yet. Record a sale to see your top sellers here.
                  </p>
                ) : (
                  <div id="topProductsList" className="top-products-list">
                    {topSellingProducts.map((entry, index) => {
                      const barPercent =
                        highestTopQty > 0
                          ? Math.round((entry.quantitySold / highestTopQty) * 100)
                          : 0;
                      return (
                        <div key={entry.product.id} className="top-product-row">
                          <span className="top-product-rank">#{index + 1}</span>
                          <div className="top-product-info">
                            <span className="top-product-name">{entry.product.name}</span>
                            <div className="top-product-bar-track">
                              <div
                                className="top-product-bar-fill"
                                style={{ width: `${barPercent}%` }}
                              ></div>
                            </div>
                          </div>
                          <span className="top-product-qty mono">{entry.quantitySold} sold</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="panel">
                <div className="panel-header">
                  <h2>Inventory Overview</h2>
                  <p className="panel-subtitle">
                    Live stock levels, demand forecast &amp; reorder status
                  </p>
                </div>

                <div className="table-scroll">
                  <table className="data-table" id="productsTable">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th>Cost Price</th>
                        <th>Selling Price</th>
                        <th>Current Stock</th>
                        <th>Avg Demand / day</th>
                        <th>Lead Time</th>
                        <th>Safety Stock</th>
                        <th>Reorder Point</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody id="productsTableBody">
                      {visibleProducts.map((product) => {
                        const { averageDemand, reorderPoint, status } = product.forecast;
                        return (
                          <tr key={product.id}>
                            <td>
                              <div className="product-cell">
                                <ProductThumb product={product} />
                                <div>
                                  <div className="product-name">{product.name}</div>
                                  {getSupplierSummary(product) && (
                                    <div className="product-suppliers-sub">
                                      From: {getSupplierSummary(product)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="product-category">{product.category}</span>
                            </td>
                            <td className="mono">₹{product.costPrice}</td>
                            <td className="mono">₹{product.sellingPrice}</td>
                            <td className="mono">{product.stock}</td>
                            <td className="mono">{averageDemand}</td>
                            <td className="mono">{product.leadTime}d</td>
                            <td className="mono">{product.safetyStock}</td>
                            <td className="mono">{reorderPoint}</td>
                            <td>
                              {status === "reorder" ? (
                                <span className="badge badge-danger">🔴 Needs Reorder</span>
                              ) : (
                                <span className="badge badge-healthy">🟢 Healthy</span>
                              )}
                            </td>
                            <td>
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-sold-one"
                                  title={
                                    product.stock <= 0
                                      ? "Out of stock"
                                      : `Quick sell 1 unit of ${product.name}`
                                  }
                                  disabled={product.stock <= 0 || quickSellingId === product.id}
                                  onClick={() => handleQuickSellOne(product)}
                                >
                                  {quickSellingId === product.id ? "..." : "-1 Sold"}
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon-sm primary"
                                  title="Reorder from supplier"
                                  onClick={() => setReorderTarget(product)}
                                >
                                  &#8635;
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon-sm primary"
                                  title="Edit"
                                  onClick={() => {
                                    setEditingProduct(product);
                                    setProductModalOpen(true);
                                  }}
                                >
                                  &#9998;
                                </button>
                                <button
                                  type="button"
                                  className="btn-icon-sm danger"
                                  title="Delete"
                                  onClick={() => handleDeleteProduct(product)}
                                >
                                  &#128465;
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {visibleProducts.length === 0 && (
                    <p id="emptyState" className="empty-state">
                      No products yet. Click <strong>+ Add Product</strong> to get started.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ===== SOLD PRODUCTS VIEW ===== */}
          {activeSection === "products" && (
            <div id="soldProductsView">
              <div className="print-report-header">
                <div>
                  <h1>InventoryPilot — Sales Report</h1>
                  <p>
                    Store: {activeStore ? activeStore.name : user?.name || "Store Owner"} &middot;
                    Owner: {user?.name || "—"} &middot; Daily Date:{" "}
                    {formatDateForDisplay(dailySalesDate || todayDateStr)}
                  </p>
                </div>
                <div className="print-report-date">
                  Printed on {formatDateForDisplay(todayDateStr)}
                </div>
              </div>

              <div className="sales-view-toolbar no-print">
                <div>
                  <h2 className="sales-view-heading">Sales &amp; Profit Summary</h2>
                  <p className="panel-subtitle">
                    Review daily or all-time sales and print a formatted sales report
                  </p>
                </div>
                <button
                  type="button"
                  id="printSalesBtn"
                  className="btn btn-primary"
                  onClick={handlePrintSalesData}
                >
                  🖨 Print Sales Data
                </button>
              </div>

              <section className="stats-grid">
                <div className="stat-card">
                  <span className="stat-label">Total Items Sold</span>
                  <span className="stat-value" id="statSoldTotalItems">
                    {soldSummary.totalItemsSold}
                  </span>
                </div>
                <div className="stat-card">
                  <span className="stat-label">Total Revenue</span>
                  <span className="stat-value" id="statSoldTotalRevenue">
                    ₹{soldSummary.totalRevenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="stat-card stat-healthy">
                  <span className="stat-label">Total Profit</span>
                  <span className="stat-value" id="statSoldTotalProfit">
                    ₹{soldSummary.totalProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </span>
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <h2>Daily Sales</h2>
                  <p className="panel-subtitle">
                    Pick a date to see exactly which products sold that day, and their revenue &amp;
                    profit
                  </p>
                </div>

                <div className="daily-sales-controls">
                  <label htmlFor="dailySalesDate">Date</label>
                  <input
                    type="date"
                    id="dailySalesDate"
                    value={dailySalesDate}
                    onChange={(e) => setDailySalesDate(e.target.value)}
                  />
                </div>

                <div className="daily-sales-summary" id="dailySalesSummary">
                  <div className="daily-summary-chip">
                    <span className="daily-summary-label">Items Sold</span>
                    <span className="daily-summary-value">{dailySummary.totalItemsSold}</span>
                  </div>
                  <div className="daily-summary-chip">
                    <span className="daily-summary-label">Revenue</span>
                    <span className="daily-summary-value">
                      ₹
                      {dailySummary.totalRevenue.toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="daily-summary-chip daily-summary-chip-success">
                    <span className="daily-summary-label">Profit</span>
                    <span className="daily-summary-value">
                      ₹
                      {dailySummary.totalProfit.toLocaleString("en-IN", {
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>

                <div className="table-scroll">
                  <table className="data-table" id="dailySalesTable">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th>Units Sold</th>
                        <th>Revenue</th>
                        <th>Profit</th>
                      </tr>
                    </thead>
                    <tbody id="dailySalesTableBody">
                      {dailySummary.dailyProducts.map((entry) => (
                        <tr key={entry.product.id}>
                          <td>
                            <div className="product-cell">
                              <ProductThumb product={entry.product} />
                              <div className="product-name">{entry.product.name}</div>
                            </div>
                          </td>
                          <td>
                            <span className="product-category">{entry.product.category}</span>
                          </td>
                          <td className="mono">{entry.quantitySold}</td>
                          <td className="mono">
                            ₹{entry.revenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                          <td className="mono">
                            ₹{entry.profit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {dailySummary.dailyProducts.length === 0 && (
                    <p id="dailySalesEmptyState" className="empty-state">
                      No sales recorded on this date.
                    </p>
                  )}
                </div>
              </section>

              <section className="panel">
                <div className="panel-header">
                  <h2>Sold Products</h2>
                  <p className="panel-subtitle">
                    Every product with at least one recorded sale, with revenue &amp; profit at
                    current prices
                  </p>
                </div>

                <div className="table-scroll">
                  <table className="data-table" id="soldProductsTable">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th>Units Sold</th>
                        <th>Revenue</th>
                        <th>Profit</th>
                      </tr>
                    </thead>
                    <tbody id="soldProductsTableBody">
                      {soldSummary.soldProducts.map((entry) => (
                        <tr key={entry.product.id}>
                          <td>
                            <div className="product-cell">
                              <ProductThumb product={entry.product} />
                              <div className="product-name">{entry.product.name}</div>
                            </div>
                          </td>
                          <td>
                            <span className="product-category">{entry.product.category}</span>
                          </td>
                          <td className="mono">{entry.quantitySold}</td>
                          <td className="mono">
                            ₹{entry.revenue.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                          <td className="mono">
                            ₹{entry.profit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {soldSummary.soldProducts.length === 0 && (
                    <p id="soldProductsEmptyState" className="empty-state">
                      No sales recorded yet. Record a sale to see it here.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ===== REORDER ALERTS VIEW ===== */}
          {activeSection === "alerts" && (
            <div id="reorderView">
              <section className="panel">
                <div className="panel-header">
                  <h2>Reorder Alerts</h2>
                  <p className="panel-subtitle">
                    Only products that have dropped to or below their reorder point, with current
                    stock left
                  </p>
                </div>

                <div className="table-scroll">
                  <table className="data-table" id="reorderTable">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Category</th>
                        <th>Cost Price</th>
                        <th>Selling Price</th>
                        <th>Current Stock</th>
                        <th>Avg Demand / day</th>
                        <th>Lead Time</th>
                        <th>Safety Stock</th>
                        <th>Reorder Point</th>
                        <th>Reorder</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody id="reorderTableBody">
                      {needsReorderProducts.map((product) => (
                        <tr key={product.id}>
                          <td>
                            <div className="product-cell">
                              <ProductThumb product={product} />
                              <div>
                                <div className="product-name">{product.name}</div>
                                {getSupplierSummary(product) && (
                                  <div className="product-suppliers-sub">
                                    From: {getSupplierSummary(product)}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="product-category">{product.category}</span>
                          </td>
                          <td className="mono">₹{product.costPrice}</td>
                          <td className="mono">₹{product.sellingPrice}</td>
                          <td className="mono">{product.stock}</td>
                          <td className="mono">{product.forecast.averageDemand}</td>
                          <td className="mono">{product.leadTime}d</td>
                          <td className="mono">{product.safetyStock}</td>
                          <td className="mono">{product.forecast.reorderPoint}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => setReorderTarget(product)}
                            >
                              Reorder
                            </button>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button
                                type="button"
                                className="btn-icon-sm primary"
                                title="Edit"
                                onClick={() => {
                                  setEditingProduct(product);
                                  setProductModalOpen(true);
                                }}
                              >
                                &#9998;
                              </button>
                              <button
                                type="button"
                                className="btn-icon-sm danger"
                                title="Delete"
                                onClick={() => handleDeleteProduct(product)}
                              >
                                &#128465;
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {needsReorderProducts.length === 0 && (
                    <p id="reorderEmptyState" className="empty-state">
                      Nothing needs reordering right now — all stock levels are healthy.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ===== VOICE NOTES VIEW ===== */}
          {activeSection === "voice" && (
            <div id="voiceNotesView">
              <section className="panel">
                <div className="panel-header voice-panel-header">
                  <div>
                    <h2>Voice Messages</h2>
                    <p className="panel-subtitle">
                      Short voice notes recorded by anyone who prefers speaking instead of filling
                      out forms
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setVoiceModalOpen(true)}
                  >
                    🎤 Record Voice Message
                  </button>
                </div>

                {voiceMessages.length === 0 ? (
                  <p className="empty-state">
                    No voice messages yet. Click <strong>🎤 Record Voice Message</strong> to send
                    one.
                  </p>
                ) : (
                  <div className="voice-messages-list">
                    {voiceMessages.map((msg) => {
                      const mins = Math.floor((msg.durationSeconds || 0) / 60);
                      const secs = (msg.durationSeconds || 0) % 60;
                      const formattedDuration = `${mins}:${String(secs).padStart(2, "0")}`;
                      const timestamp = msg.createdAt
                        ? new Date(msg.createdAt).toLocaleString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "";

                      return (
                        <div key={msg.id} className="voice-message-card">
                          <div className="voice-message-top">
                            <div className="voice-message-meta">
                              <span className="voice-sender">{msg.senderName || "Store User"}</span>
                              <span className="product-category">{msg.category}</span>
                              <span
                                className={`badge ${
                                  msg.status === "Reviewed" ? "badge-healthy" : "badge-danger"
                                }`}
                              >
                                {msg.status === "Reviewed" ? "✓ Reviewed" : "● New"}
                              </span>
                            </div>
                            <span className="voice-timestamp mono">
                              {formattedDuration} · {timestamp}
                            </span>
                          </div>

                          <audio controls src={msg.audioData} className="voice-audio-player" />

                          {msg.actionSummary && (
                            <div className="voice-action-badge">
                              ⚡ {msg.actionSummary}
                            </div>
                          )}

                          {msg.transcript && (
                            <p className="voice-transcript-text">&ldquo;{msg.transcript}&rdquo;</p>
                          )}

                          <div className="voice-message-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleToggleVoiceStatus(msg)}
                            >
                              {msg.status === "Reviewed" ? "Mark as New" : "Mark Reviewed"}
                            </button>
                            <button
                              type="button"
                              className="btn-icon-sm danger"
                              title="Delete voice message"
                              onClick={() => handleDeleteVoiceMessage(msg)}
                            >
                              &#128465;
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      {/* ============ MODALS ============ */}
      <ProductModal
        isOpen={productModalOpen}
        editingProduct={editingProduct}
        products={products}
        categories={categories}
        onClose={() => setProductModalOpen(false)}
        onOpenCategories={() => setCategoriesModalOpen(true)}
        onSave={handleSaveProduct}
      />

      <SaleModal
        isOpen={saleModalOpen}
        products={products}
        onClose={() => setSaleModalOpen(false)}
        onRecordSale={handleRecordSale}
      />

      <ReorderModal
        isOpen={Boolean(reorderTarget)}
        product={reorderTarget}
        forecast={reorderTarget?.forecast}
        onClose={() => setReorderTarget(null)}
        onPlaceReorder={handlePlaceReorder}
      />

      <CategoriesModal
        isOpen={categoriesModalOpen}
        categories={categories}
        onClose={() => setCategoriesModalOpen(false)}
        onAddCategory={handleAddCategory}
        onDeleteCategory={handleDeleteCategory}
      />

      <VoiceMessageModal
        isOpen={voiceModalOpen}
        senderName={user?.name}
        products={products}
        onClose={() => setVoiceModalOpen(false)}
        onSave={handleSaveVoiceMessage}
      />

      <StoresModal
        isOpen={storesModalOpen}
        stores={stores}
        activeStoreId={activeStoreId}
        onClose={() => setStoresModalOpen(false)}
        onSelectStore={handleSelectStore}
        onCreateStore={handleCreateStore}
        onRenameStore={handleRenameStore}
        onUpdateStoreMpin={handleUpdateStoreMpin}
        onDeleteStore={handleDeleteStore}
      />

      <StoreMpinModal
        store={mpinPromptStore}
        canCancel={Boolean(
          mpinPromptStore &&
            (mpinPromptStore.id !== activeStoreId || !isActiveStoreLocked)
        )}
        onVerify={handleVerifyStoreMpin}
        onCancel={() => setMpinPromptStore(null)}
        onOpenStores={() => {
          setMpinPromptStore(null);
          setStoresModalOpen(true);
        }}
      />
    </div>
  );
}
