const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = process.env.PORT || 5001;
const JWT_SECRET = process.env.JWT_SECRET || "inventorypilot_ce1_dev_secret_2026";
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const PUBLIC_DIR = path.join(__dirname, "public");

app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));
app.use(express.static(PUBLIC_DIR));

/* ================= JSON FILE DATA STORAGE ================= */
const DEFAULT_DB = {
  users: [],
  stores: [],
  categories: [],
  products: [],
  sales: [],
  reorders: [],
  voiceMessages: [],
};

function ensureDbFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2), "utf8");
  }
}

function readDb() {
  ensureDbFile();
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    const parsed = JSON.parse(raw || "{}");
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      stores: Array.isArray(parsed.stores) ? parsed.stores : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      products: Array.isArray(parsed.products) ? parsed.products : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      reorders: Array.isArray(parsed.reorders) ? parsed.reorders : [],
      voiceMessages: Array.isArray(parsed.voiceMessages) ? parsed.voiceMessages : [],
    };
  } catch {
    return { ...DEFAULT_DB };
  }
}

function writeDb(db) {
  ensureDbFile();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

function generateId() {
  return crypto.randomBytes(12).toString("hex");
}

/* ================= AUTH & STORE HELPERS ================= */
function signUserToken(userId) {
  return jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: "7d" });
}

function signStoreToken(store) {
  return jwt.sign(
    { storeId: store._id, userId: store.user || null, type: "store_mpin" },
    JWT_SECRET,
    { expiresIn: "12h" }
  );
}

function verifyStoreToken(token, store, reqUser) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.type !== "store_mpin") return false;
    if (decoded.storeId !== store._id) return false;
    if (reqUser && decoded.userId && decoded.userId !== reqUser._id) return false;
    return true;
  } catch {
    return false;
  }
}

function optionalAuth(req, _res, next) {
  req.user = null;
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) {
    try {
      const token = auth.split(" ")[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      const db = readDb();
      const user = db.users.find((u) => u._id === decoded.id);
      if (user) {
        req.user = { _id: user._id, name: user.name, email: user.email, createdAt: user.createdAt };
      }
    } catch {
      req.user = null;
    }
  }
  next();
}

function protect(req, res, next) {
  optionalAuth(req, res, () => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: "Not authorized" });
    }
    next();
  });
}

function attachStoreContext(req, res, next) {
  const rawStoreId = req.headers["x-store-id"] || req.query.storeId || (req.body && req.body.storeId);
  if (!rawStoreId) {
    req.storeId = null;
    req.store = null;
    return next();
  }

  const db = readDb();
  const store = db.stores.find((s) => s._id === rawStoreId);
  if (!store) {
    return res.status(404).json({ success: false, error: "Store not found" });
  }
  if (req.user && store.user && store.user !== req.user._id) {
    return res.status(403).json({ success: false, error: "Not authorized to access this store" });
  }
  if (store.hasMpin) {
    const storeToken = req.headers["x-store-token"] || "";
    if (!storeToken || !verifyStoreToken(storeToken, store, req.user)) {
      return res.status(423).json({
        success: false,
        code: "STORE_LOCKED",
        error: `Store "${store.name}" is locked. Enter its MPIN to continue.`,
      });
    }
  }
  req.storeId = store._id;
  req.store = store;
  next();
}

function matchesScope(record, req) {
  if (req.storeId) return record.store === req.storeId;
  if (req.user) return record.user === req.user._id;
  return !record.user;
}

function sanitizeStore(store) {
  const { mpinHash: _removed, ...rest } = store;
  return rest;
}

function normalizeSuppliers(suppliers, fallbackDealer) {
  const list = Array.isArray(suppliers)
    ? suppliers
        .map((s) => {
          if (typeof s === "string") return { name: s.trim(), unitPrice: null };
          if (s && typeof s.name === "string") {
            const raw = s.unitPrice;
            const hasPrice = raw !== undefined && raw !== null && raw !== "" && !isNaN(raw);
            return { name: s.name.trim(), unitPrice: hasPrice ? Math.max(0, Number(raw)) : null };
          }
          return null;
        })
        .filter((s) => s && s.name !== "")
    : [];

  const seen = new Set();
  const unique = [];
  for (const item of list) {
    const key = item.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  if (unique.length === 0 && fallbackDealer && fallbackDealer.trim()) {
    unique.push({ name: fallbackDealer.trim(), unitPrice: null });
  }
  return unique;
}

/* ================= HEALTH & INDEX ================= */
app.get("/api/health", (_req, res) => {
  res.json({
    status: "online",
    message: "InventoryPilot CE1 Data Storage API is healthy",
    storage: "JSON file (data/db.json)",
    timestamp: new Date().toISOString(),
  });
});

/* ================= AUTH ROUTES ================= */
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ success: false, error: "Please provide name, email, and password" });
  }
  if (password.length < 8) {
    return res.status(400).json({ success: false, error: "Password must be at least 8 characters long" });
  }

  const db = readDb();
  const cleanEmail = email.toLowerCase().trim();
  if (db.users.some((u) => u.email === cleanEmail)) {
    return res.status(400).json({ success: false, error: "An account with this email already exists" });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = {
    _id: generateId(),
    name: name.trim(),
    email: cleanEmail,
    password: passwordHash,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  writeDb(db);

  res.status(201).json({
    success: true,
    token: signUserToken(user._id),
    user: { id: user._id, name: user.name, email: user.email },
  });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ success: false, error: "Please provide email and password" });
  }
  const db = readDb();
  const user = db.users.find((u) => u.email === email.toLowerCase().trim());
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ success: false, error: "Invalid email or password" });
  }
  res.json({
    success: true,
    token: signUserToken(user._id),
    user: { id: user._id, name: user.name, email: user.email },
  });
});

app.get("/api/auth/me", protect, (req, res) => {
  res.json({ success: true, user: req.user });
});

/* ================= STORE ROUTES ================= */
app.get("/api/stores", optionalAuth, (req, res) => {
  const db = readDb();
  const ownerId = req.user ? req.user._id : null;
  let stores = db.stores.filter((s) => (ownerId ? s.user === ownerId : !s.user));

  if (stores.length === 0) {
    const defaultStore = {
      _id: generateId(),
      user: ownerId,
      name: "Main Store",
      location: "",
      isDefault: true,
      hasMpin: false,
      mpinHash: "",
      createdAt: new Date().toISOString(),
    };
    db.stores.push(defaultStore);
    writeDb(db);
    stores = [defaultStore];
  }

  res.json({ success: true, count: stores.length, data: stores.map(sanitizeStore) });
});

app.post("/api/stores", optionalAuth, async (req, res) => {
  const { name, location, mpin } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: "Store name is required" });
  }

  const db = readDb();
  const ownerId = req.user ? req.user._id : null;
  const ownerStores = db.stores.filter((s) => (ownerId ? s.user === ownerId : !s.user));
  const trimmedName = name.trim();

  if (ownerStores.some((s) => s.name.toLowerCase() === trimmedName.toLowerCase())) {
    return res.status(400).json({ success: false, error: "You already have a store with this name" });
  }

  let hasMpin = false;
  let mpinHash = "";
  if (mpin !== undefined && String(mpin).trim() !== "") {
    const normalized = String(mpin).trim();
    if (!/^\d{4,6}$/.test(normalized)) {
      return res.status(400).json({ success: false, error: "MPIN must be 4 to 6 numeric digits." });
    }
    for (const other of ownerStores.filter((s) => s.hasMpin && s.mpinHash)) {
      if (await bcrypt.compare(normalized, other.mpinHash)) {
        return res.status(400).json({
          success: false,
          error: `This MPIN is already used by "${other.name}". Please set a different MPIN for each store.`,
        });
      }
    }
    hasMpin = true;
    mpinHash = await bcrypt.hash(normalized, 10);
  }

  const store = {
    _id: generateId(),
    user: ownerId,
    name: trimmedName,
    location: typeof location === "string" ? location.trim() : "",
    isDefault: ownerStores.length === 0,
    hasMpin,
    mpinHash,
    createdAt: new Date().toISOString(),
  };

  db.stores.push(store);
  writeDb(db);

  res.status(201).json({
    success: true,
    data: sanitizeStore(store),
    ...(hasMpin ? { storeToken: signStoreToken(store) } : {}),
  });
});

app.put("/api/stores/:id", optionalAuth, (req, res) => {
  const db = readDb();
  const store = db.stores.find((s) => s._id === req.params.id);
  if (!store) return res.status(404).json({ success: false, error: "Store not found" });
  if (req.user && store.user && store.user !== req.user._id) {
    return res.status(403).json({ success: false, error: "Not authorized to update this store" });
  }

  const { name, location } = req.body || {};
  if (name !== undefined) {
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: "Store name cannot be empty" });
    }
    const trimmedName = name.trim();
    const dup = db.stores.some(
      (s) =>
        s._id !== store._id &&
        (req.user ? s.user === req.user._id : !s.user) &&
        s.name.toLowerCase() === trimmedName.toLowerCase()
    );
    if (dup) {
      return res.status(400).json({ success: false, error: "You already have another store with this name" });
    }
    store.name = trimmedName;
  }
  if (location !== undefined) store.location = typeof location === "string" ? location.trim() : "";

  writeDb(db);
  res.json({ success: true, data: sanitizeStore(store) });
});

app.put("/api/stores/:id/mpin", optionalAuth, async (req, res) => {
  const db = readDb();
  const store = db.stores.find((s) => s._id === req.params.id);
  if (!store) return res.status(404).json({ success: false, error: "Store not found" });
  if (req.user && store.user && store.user !== req.user._id) {
    return res.status(403).json({ success: false, error: "Not authorized" });
  }

  const { currentMpin, newMpin, removeMpin } = req.body || {};
  if (store.hasMpin) {
    if (!currentMpin || !(await bcrypt.compare(String(currentMpin), store.mpinHash))) {
      return res.status(401).json({ success: false, error: "Current MPIN is incorrect" });
    }
  }

  if (removeMpin) {
    store.hasMpin = false;
    store.mpinHash = "";
    writeDb(db);
    return res.json({ success: true, data: sanitizeStore(store) });
  }

  const normalized = String(newMpin || "").trim();
  if (!/^\d{4,6}$/.test(normalized)) {
    return res.status(400).json({ success: false, error: "MPIN must be 4 to 6 numeric digits." });
  }

  const otherStores = db.stores.filter(
    (s) => s._id !== store._id && (req.user ? s.user === req.user._id : !s.user) && s.hasMpin && s.mpinHash
  );
  for (const other of otherStores) {
    if (await bcrypt.compare(normalized, other.mpinHash)) {
      return res.status(400).json({
        success: false,
        error: `This MPIN is already used by "${other.name}". Please set a different MPIN for each store.`,
      });
    }
  }

  store.hasMpin = true;
  store.mpinHash = await bcrypt.hash(normalized, 10);
  writeDb(db);
  res.json({ success: true, data: sanitizeStore(store), storeToken: signStoreToken(store) });
});

app.post("/api/stores/:id/verify-mpin", optionalAuth, async (req, res) => {
  const db = readDb();
  const store = db.stores.find((s) => s._id === req.params.id);
  if (!store) return res.status(404).json({ success: false, error: "Store not found" });
  if (req.user && store.user && store.user !== req.user._id) {
    return res.status(403).json({ success: false, error: "Not authorized" });
  }

  if (!store.hasMpin) {
    return res.json({ success: true, verified: true, storeToken: signStoreToken(store) });
  }
  const { mpin } = req.body || {};
  if (!mpin || !(await bcrypt.compare(String(mpin), store.mpinHash))) {
    return res.status(401).json({ success: false, error: "Incorrect MPIN. Please try again." });
  }
  res.json({ success: true, verified: true, storeToken: signStoreToken(store) });
});

app.delete("/api/stores/:id", optionalAuth, (req, res) => {
  const db = readDb();
  const store = db.stores.find((s) => s._id === req.params.id);
  if (!store) return res.status(404).json({ success: false, error: "Store not found" });
  if (req.user && store.user && store.user !== req.user._id) {
    return res.status(403).json({ success: false, error: "Not authorized" });
  }
  if (store.hasMpin) {
    const storeToken = req.headers["x-store-token"] || "";
    if (!storeToken || !verifyStoreToken(storeToken, store, req.user)) {
      return res.status(423).json({
        success: false,
        code: "STORE_LOCKED",
        error: `Unlock "${store.name}" with its MPIN before deleting it.`,
      });
    }
  }
  const ownerStores = db.stores.filter((s) => (req.user ? s.user === req.user._id : !s.user));
  if (ownerStores.length <= 1) {
    return res.status(400).json({ success: false, error: "You must keep at least one store in your account" });
  }

  db.products = db.products.filter((p) => p.store !== store._id);
  db.categories = db.categories.filter((c) => c.store !== store._id);
  db.sales = db.sales.filter((s) => s.store !== store._id);
  db.reorders = db.reorders.filter((r) => r.store !== store._id);
  db.voiceMessages = db.voiceMessages.filter((v) => v.store !== store._id);
  db.stores = db.stores.filter((s) => s._id !== store._id);
  writeDb(db);
  res.json({ success: true, data: { id: req.params.id } });
});

/* ================= CATEGORY ROUTES ================= */
app.get("/api/categories", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const categories = db.categories
    .filter((c) => matchesScope(c, req))
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json({ success: true, count: categories.length, data: categories });
});

app.post("/api/categories", optionalAuth, attachStoreContext, (req, res) => {
  const { name } = req.body || {};
  if (!name || !name.trim()) {
    return res.status(400).json({ success: false, error: "Category name is required" });
  }
  const trimmedName = name.trim();
  const db = readDb();
  const dup = db.categories.some(
    (c) => matchesScope(c, req) && c.name.toLowerCase() === trimmedName.toLowerCase()
  );
  if (dup) {
    return res.status(400).json({ success: false, error: "This category already exists" });
  }
  const category = {
    _id: generateId(),
    user: req.user ? req.user._id : null,
    store: req.storeId || null,
    name: trimmedName,
    createdAt: new Date().toISOString(),
  };
  db.categories.push(category);
  writeDb(db);
  res.status(201).json({ success: true, data: category });
});

app.delete("/api/categories/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const raw = decodeURIComponent(req.params.id).trim();
  const idx = db.categories.findIndex(
    (c) =>
      matchesScope(c, req) &&
      (c._id === req.params.id || c.name.toLowerCase() === raw.toLowerCase())
  );
  if (idx === -1) return res.status(404).json({ success: false, error: "Category not found" });
  const [removed] = db.categories.splice(idx, 1);
  writeDb(db);
  res.json({ success: true, data: { id: removed._id, name: removed.name } });
});

/* ================= PRODUCT ROUTES ================= */
app.get("/api/products", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  let products = db.products.filter((p) => matchesScope(p, req));

  if (req.query.search) {
    const q = req.query.search.toLowerCase();
    products = products.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.dealer && p.dealer.toLowerCase().includes(q))
    );
  }
  if (req.query.category && req.query.category !== "all") {
    products = products.filter((p) => p.category === req.query.category);
  }
  if (req.query.status === "reorder") {
    products = products.filter((p) => p.stock <= p.safetyStock);
  } else if (req.query.status === "healthy") {
    products = products.filter((p) => p.stock > p.safetyStock);
  }

  res.json({ success: true, count: products.length, data: products });
});

app.get("/api/products/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const product = db.products.find((p) => p._id === req.params.id);
  if (!product) return res.status(404).json({ success: false, error: "Product not found" });
  res.json({ success: true, data: product });
});

app.post("/api/products", optionalAuth, attachStoreContext, (req, res) => {
  const { name, category, costPrice, sellingPrice, stock, leadTime, safetyStock, image, dealer, suppliers } =
    req.body || {};
  if (!name || !category) {
    return res.status(400).json({ success: false, error: "Product name and category are required" });
  }
  const db = readDb();
  const trimmedName = name.trim();
  const dup = db.products.some(
    (p) => matchesScope(p, req) && p.name.toLowerCase() === trimmedName.toLowerCase()
  );
  if (dup) {
    return res.status(400).json({ success: false, error: "A product with this name already exists" });
  }

  const normalizedSuppliers = normalizeSuppliers(suppliers, dealer);
  const primaryDealer = (dealer && dealer.trim()) || (normalizedSuppliers[0]?.name || "");

  const product = {
    _id: generateId(),
    user: req.user ? req.user._id : null,
    store: req.storeId || null,
    name: trimmedName,
    category: category.trim(),
    costPrice: costPrice !== undefined ? Number(costPrice) : 0,
    sellingPrice: sellingPrice !== undefined ? Number(sellingPrice) : 0,
    stock: stock !== undefined ? Number(stock) : 0,
    leadTime: leadTime !== undefined ? Number(leadTime) : 7,
    safetyStock: safetyStock !== undefined ? Number(safetyStock) : 5,
    image: image || "",
    dealer: primaryDealer,
    suppliers: normalizedSuppliers,
    createdAt: new Date().toISOString(),
  };
  db.products.push(product);
  writeDb(db);
  res.status(201).json({ success: true, data: product });
});

app.put("/api/products/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const product = db.products.find((p) => p._id === req.params.id);
  if (!product) return res.status(404).json({ success: false, error: "Product not found" });

  const { name, category, costPrice, sellingPrice, stock, leadTime, safetyStock, image, dealer, suppliers } =
    req.body || {};

  if (name && name.trim().toLowerCase() !== product.name.toLowerCase()) {
    const dup = db.products.some(
      (p) =>
        p._id !== product._id &&
        (product.store ? p.store === product.store : matchesScope(p, req)) &&
        p.name.toLowerCase() === name.trim().toLowerCase()
    );
    if (dup) {
      return res.status(400).json({ success: false, error: "A product with this name already exists" });
    }
  }

  if (name !== undefined) product.name = name.trim();
  if (category !== undefined) product.category = category.trim();
  if (costPrice !== undefined) product.costPrice = Number(costPrice);
  if (sellingPrice !== undefined) product.sellingPrice = Number(sellingPrice);
  if (stock !== undefined) product.stock = Number(stock);
  if (leadTime !== undefined) product.leadTime = Number(leadTime);
  if (safetyStock !== undefined) product.safetyStock = Number(safetyStock);
  if (image !== undefined && image !== null) product.image = image;
  if (suppliers !== undefined) {
    const normalizedSuppliers = normalizeSuppliers(suppliers, dealer);
    product.suppliers = normalizedSuppliers;
    product.dealer = (dealer && dealer.trim()) || (normalizedSuppliers[0]?.name || "");
  } else if (dealer !== undefined) {
    product.dealer = dealer.trim();
  }

  writeDb(db);
  res.json({ success: true, data: product });
});

app.delete("/api/products/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const idx = db.products.findIndex((p) => p._id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, error: "Product not found" });
  const [removed] = db.products.splice(idx, 1);
  db.sales = db.sales.filter((s) => s.productId !== removed._id);
  db.reorders = db.reorders.filter((r) => r.productId !== removed._id);
  writeDb(db);
  res.json({ success: true, data: { id: req.params.id } });
});

/* ================= SALE ROUTES ================= */
app.get("/api/sales", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  let sales = db.sales.filter((s) => matchesScope(s, req));
  if (req.query.productId) {
    sales = sales.filter((s) => s.productId === req.query.productId);
  }
  sales.sort((a, b) => new Date(b.date) - new Date(a.date));
  res.json({ success: true, count: sales.length, data: sales });
});

app.get("/api/sales/product/:productId", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const sales = db.sales
    .filter((s) => s.productId === req.params.productId)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  res.json({ success: true, count: sales.length, data: sales });
});

app.post("/api/sales", optionalAuth, attachStoreContext, (req, res) => {
  const { productId, quantity, date } = req.body || {};
  if (!productId) return res.status(400).json({ success: false, error: "Product ID is required" });
  const qty = Number(quantity);
  if (!qty || isNaN(qty) || qty <= 0) {
    return res.status(400).json({ success: false, error: "Quantity must be greater than 0" });
  }

  const db = readDb();
  const product = db.products.find((p) => p._id === productId);
  if (!product) return res.status(404).json({ success: false, error: "Product not found" });
  if (qty > product.stock) {
    return res.status(400).json({
      success: false,
      error: `Insufficient stock! Only ${product.stock} unit(s) available.`,
    });
  }

  product.stock -= qty;
  const sale = {
    _id: generateId(),
    user: req.user ? req.user._id : null,
    store: product.store || req.storeId || null,
    productId: product._id,
    productName: product.name,
    quantity: qty,
    unitPrice: product.sellingPrice,
    totalAmount: Number((product.sellingPrice * qty).toFixed(2)),
    date: date ? new Date(date).toISOString() : new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  db.sales.push(sale);
  writeDb(db);
  res.status(201).json({ success: true, data: sale, updatedStock: product.stock });
});

app.delete("/api/sales/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const idx = db.sales.findIndex((s) => s._id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, error: "Sale record not found" });
  const [sale] = db.sales.splice(idx, 1);
  if (req.query.restoreStock !== "false") {
    const product = db.products.find((p) => p._id === sale.productId);
    if (product) product.stock += sale.quantity;
  }
  writeDb(db);
  res.json({ success: true, data: { id: req.params.id } });
});

/* ================= REORDER ROUTES ================= */
app.get("/api/reorders", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const reorders = db.reorders.filter((r) => matchesScope(r, req));
  res.json({ success: true, count: reorders.length, data: reorders });
});

app.post("/api/reorders", optionalAuth, attachStoreContext, (req, res) => {
  const { productId, quantity, unitPrice, dealer, expectedDate, notes } = req.body || {};
  if (!productId) return res.status(400).json({ success: false, error: "Product ID is required" });
  const qty = Number(quantity);
  const price = Number(unitPrice);
  if (!qty || isNaN(qty) || qty <= 0) {
    return res.status(400).json({ success: false, error: "Quantity must be greater than 0" });
  }
  if (isNaN(price) || price < 0) {
    return res.status(400).json({ success: false, error: "Unit price cannot be negative" });
  }

  const db = readDb();
  const product = db.products.find((p) => p._id === productId);
  if (!product) return res.status(404).json({ success: false, error: "Product not found" });

  const reorder = {
    _id: generateId(),
    user: req.user ? req.user._id : null,
    store: product.store || req.storeId || null,
    productId: product._id,
    productName: product.name,
    quantity: qty,
    unitPrice: price,
    totalCost: Number((price * qty).toFixed(2)),
    dealer: dealer ? dealer.trim() : product.dealer || "",
    expectedDate: expectedDate || "",
    notes: notes ? notes.trim() : "",
    placedOn: new Date().toISOString(),
    status: "Ordered",
  };
  db.reorders.push(reorder);

  product.stock += qty;
  product.costPrice = price;
  if (dealer && dealer.trim()) {
    const cleanDealer = dealer.trim();
    product.dealer = cleanDealer;
    product.suppliers = Array.isArray(product.suppliers) ? product.suppliers : [];
    const existing = product.suppliers.find((s) => s.name.toLowerCase() === cleanDealer.toLowerCase());
    if (existing) existing.unitPrice = price;
    else product.suppliers.push({ name: cleanDealer, unitPrice: price });
  }
  writeDb(db);
  res.status(201).json({ success: true, data: reorder, updatedProduct: product });
});

app.put("/api/reorders/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const reorder = db.reorders.find((r) => r._id === req.params.id);
  if (!reorder) return res.status(404).json({ success: false, error: "Reorder record not found" });
  if (req.body.status) reorder.status = req.body.status;
  if (req.body.notes !== undefined) reorder.notes = String(req.body.notes).trim();
  writeDb(db);
  res.json({ success: true, data: reorder });
});

app.delete("/api/reorders/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const idx = db.reorders.findIndex((r) => r._id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, error: "Reorder record not found" });
  const [reorder] = db.reorders.splice(idx, 1);
  if (req.query.revertStock === "true" && reorder.productId && reorder.quantity) {
    const product = db.products.find((p) => p._id === reorder.productId);
    if (product) product.stock = Math.max(0, product.stock - reorder.quantity);
  }
  writeDb(db);
  res.json({ success: true, data: { id: req.params.id } });
});

/* ================= ANALYTICS & VOICE MESSAGE ROUTES ================= */
app.get("/api/analytics/dashboard", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const products = db.products.filter((p) => matchesScope(p, req));
  const sales = db.sales.filter((s) => matchesScope(s, req));
  const reorders = db.reorders.filter((r) => matchesScope(r, req));

  const totalInventoryCostValue = products.reduce((sum, p) => sum + p.stock * p.costPrice, 0);
  const totalPotentialRetailValue = products.reduce((sum, p) => sum + p.stock * p.sellingPrice, 0);
  const totalRevenue = sales.reduce((sum, s) => sum + (s.totalAmount || s.quantity * (s.unitPrice || 0)), 0);

  res.json({
    success: true,
    data: {
      products: {
        totalCount: products.length,
        totalInventoryCostValue: Number(totalInventoryCostValue.toFixed(2)),
        totalPotentialRetailValue: Number(totalPotentialRetailValue.toFixed(2)),
        lowStockCount: products.filter((p) => p.stock <= p.safetyStock).length,
      },
      sales: {
        totalSalesCount: sales.length,
        totalUnitsSold: sales.reduce((sum, s) => sum + s.quantity, 0),
        totalRevenue: Number(totalRevenue.toFixed(2)),
      },
      reorders: {
        totalCount: reorders.length,
        totalCost: Number(reorders.reduce((sum, r) => sum + (r.totalCost || 0), 0).toFixed(2)),
      },
    },
  });
});

app.get("/api/voice-messages", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const messages = db.voiceMessages
    .filter((m) => matchesScope(m, req))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ success: true, count: messages.length, data: messages });
});

app.post("/api/voice-messages", optionalAuth, attachStoreContext, (req, res) => {
  const { audioData, mimeType, durationSeconds, transcript, category, senderName, actionType, actionSummary, status } =
    req.body || {};
  if (!audioData || typeof audioData !== "string") {
    return res.status(400).json({ success: false, error: "Valid audio recording data is required" });
  }
  const db = readDb();
  const msg = {
    _id: generateId(),
    user: req.user ? req.user._id : null,
    store: req.storeId || null,
    senderName: (senderName && senderName.trim()) || (req.user && req.user.name) || "Store User",
    category: category || "General Note",
    audioData,
    mimeType: mimeType || "audio/webm",
    durationSeconds: Math.max(0, Number(durationSeconds) || 0),
    transcript: typeof transcript === "string" ? transcript.trim() : "",
    actionType: actionType || "none",
    actionSummary: actionSummary || "",
    status: ["New", "Reviewed"].includes(status) ? status : "New",
    createdAt: new Date().toISOString(),
  };
  db.voiceMessages.push(msg);
  writeDb(db);
  res.status(201).json({ success: true, data: msg });
});

app.put("/api/voice-messages/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const msg = db.voiceMessages.find((m) => m._id === req.params.id);
  if (!msg) return res.status(404).json({ success: false, error: "Voice message not found" });
  if (req.body.status && ["New", "Reviewed"].includes(req.body.status)) msg.status = req.body.status;
  if (typeof req.body.transcript === "string") msg.transcript = req.body.transcript.trim();
  writeDb(db);
  res.json({ success: true, data: msg });
});

app.delete("/api/voice-messages/:id", optionalAuth, attachStoreContext, (req, res) => {
  const db = readDb();
  const idx = db.voiceMessages.findIndex((m) => m._id === req.params.id);
  if (idx === -1) return res.status(404).json({ success: false, error: "Voice message not found" });
  db.voiceMessages.splice(idx, 1);
  writeDb(db);
  res.json({ success: true, data: { id: req.params.id } });
});

app.use("/api/*", (_req, res) => {
  res.status(404).json({ success: false, error: "API route not found" });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`InventoryPilot CE1 running at http://localhost:${PORT}`);
  });
}

module.exports = app;
