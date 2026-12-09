export const MOVING_AVERAGE_WINDOW = 5;
export const TOP_SELLING_LIMIT = 5;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_UPPERCASE_REGEX = /[A-Z]/;
export const PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/;'`~]/;

const EXCHANGE_RATE_API_URL = "https://open.er-api.com/v6/latest/INR";
let cachedInrToUsdRate = null;

export function toDateKey(value) {
  if (!value) return "";
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.000)?Z$/.test(str)) {
    return str.slice(0, 10);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getTodayDate() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function addDaysToDate(dateStr, days) {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDateForDisplay(dateStr) {
  const date = new Date(`${dateStr}T00:00:00`);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function getInitials(name = "") {
  const trimmed = name.trim();
  if (!trimmed) return "—";
  return trimmed
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

export function readImageAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export async function fetchInrToUsdRate() {
  if (cachedInrToUsdRate !== null) return cachedInrToUsdRate;
  try {
    const response = await fetch(EXCHANGE_RATE_API_URL);
    if (!response.ok) {
      throw new Error(`Exchange rate request failed with status ${response.status}`);
    }
    const data = await response.json();
    const rate = data && data.rates ? data.rates.USD : undefined;
    if (typeof rate !== "number") {
      throw new Error("USD rate missing from API response.");
    }
    cachedInrToUsdRate = rate;
    return rate;
  } catch (err) {
    console.error("Could not fetch live exchange rate:", err);
    return null;
  }
}

/* ================= AUTH VALIDATION ================= */
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getPasswordRuleFailures(password) {
  const failures = [];
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    failures.push(`At least ${PASSWORD_MIN_LENGTH} characters`);
  }
  if (!PASSWORD_UPPERCASE_REGEX.test(password || "")) {
    failures.push("At least one uppercase letter");
  }
  if (!PASSWORD_SPECIAL_CHAR_REGEX.test(password || "")) {
    failures.push("At least one special character (e.g. ! @ # $ %)");
  }
  return failures;
}

export function validateSignup(values) {
  const errors = {};
  if (!values.name || values.name.trim() === "") {
    errors.name = "Name is required.";
  }
  if (!values.email || values.email.trim() === "") {
    errors.email = "Email is required.";
  } else if (!isValidEmail(values.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  const passwordFailures = getPasswordRuleFailures(values.password);
  if (passwordFailures.length > 0) {
    errors.password = `Password must include: ${passwordFailures.join(", ")}.`;
  }
  if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Passwords do not match.";
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateLogin(values) {
  const errors = {};
  if (!values.email || values.email.trim() === "") errors.email = "Email is required.";
  if (!values.password || values.password === "") errors.password = "Password is required.";
  return { isValid: Object.keys(errors).length === 0, errors };
}

/* ================= INVENTORY VALIDATION ================= */
export function validateProduct(values, products, editingId) {
  const errors = {};
  if (!values.name || values.name.trim() === "") {
    errors.name = "Product name is required.";
  } else {
    const duplicate = products.find(
      (p) =>
        p.name.trim().toLowerCase() === values.name.trim().toLowerCase() &&
        p.id !== editingId &&
        p._id !== editingId
    );
    if (duplicate) {
      errors.name = "A product with this name already exists.";
    }
  }

  if (!values.category || values.category.trim() === "") {
    errors.category = "Please select a category.";
  }
  if (values.costPrice === "" || isNaN(values.costPrice) || Number(values.costPrice) < 0) {
    errors.costPrice = "Enter a valid cost price (0 or more).";
  }
  if (values.sellingPrice === "" || isNaN(values.sellingPrice) || Number(values.sellingPrice) < 0) {
    errors.sellingPrice = "Enter a valid selling price (0 or more).";
  }
  if (values.stock === "" || isNaN(values.stock) || Number(values.stock) < 0) {
    errors.stock = "Stock cannot be empty or negative.";
  }
  if (values.leadTime === "" || isNaN(values.leadTime) || Number(values.leadTime) < 0) {
    errors.leadTime = "Lead time cannot be empty or negative.";
  }
  if (values.safetyStock === "" || isNaN(values.safetyStock) || Number(values.safetyStock) < 0) {
    errors.safetyStock = "Safety stock cannot be empty or negative.";
  }

  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateSale(values, products) {
  const errors = {};
  if (!values.productId) {
    errors.productId = "Please select a product.";
  }
  const quantity = Number(values.quantity);
  if (values.quantity === "" || isNaN(quantity) || quantity <= 0) {
    errors.quantity = "Quantity must be a number greater than 0.";
  }
  if (values.productId && !isNaN(quantity) && quantity > 0) {
    const product = products.find((p) => p.id === values.productId || p._id === values.productId);
    if (product && quantity > product.stock) {
      errors.quantity = `Only ${product.stock} unit(s) left in stock.`;
    }
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateReorder(values) {
  const errors = {};
  const quantity = Number(values.quantity);
  if (values.quantity === "" || isNaN(quantity) || quantity <= 0) {
    errors.quantity = "Enter a quantity greater than 0.";
  }
  const unitPrice = Number(values.unitPrice);
  if (values.unitPrice === "" || isNaN(unitPrice) || unitPrice < 0) {
    errors.unitPrice = "Unit price is invalid.";
  }
  return { isValid: Object.keys(errors).length === 0, errors };
}

export function validateCategoryName(name, categories) {
  const trimmed = (name || "").trim();
  if (trimmed === "") {
    return { isValid: false, error: "Category name is required." };
  }
  const duplicate = categories.find((cat) => cat.toLowerCase() === trimmed.toLowerCase());
  if (duplicate) {
    return { isValid: false, error: "This category already exists." };
  }
  return { isValid: true, error: null };
}

/* ================= FORECAST & ANALYTICS ================= */
export function getSalesForProduct(sales, productId) {
  return sales
    .filter(
      (sale) =>
        sale.productId === productId ||
        sale.productId?._id === productId ||
        sale.product === productId
    )
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

export function calculateAverageDemand(sales, productId) {
  const productSales = getSalesForProduct(sales, productId);
  if (productSales.length === 0) return 0;
  const recentSales = productSales.slice(-MOVING_AVERAGE_WINDOW);
  const totalQuantity = recentSales.reduce((sum, sale) => sum + sale.quantity, 0);
  return Math.round((totalQuantity / recentSales.length) * 100) / 100;
}

export function calculateReorderPoint(averageDemand, leadTime, safetyStock) {
  const reorderPoint = averageDemand * leadTime + safetyStock;
  return Math.round(reorderPoint * 100) / 100;
}

export function getInventoryStatus(currentStock, reorderPoint) {
  return currentStock <= reorderPoint ? "reorder" : "healthy";
}

export function getProductForecast(product, sales) {
  const averageDemand = calculateAverageDemand(sales, product.id);
  const reorderPoint = calculateReorderPoint(averageDemand, product.leadTime, product.safetyStock);
  const status = getInventoryStatus(product.stock, reorderPoint);
  return { averageDemand, reorderPoint, status };
}


function buildSalesBreakdown(salesList, products) {
  const productMap = new Map(products.map((p) => [p.id, p]));
  const totalsByProductId = salesList.reduce((totals, sale) => {
    totals[sale.productId] = (totals[sale.productId] || 0) + sale.quantity;
    return totals;
  }, {});

  const entries = Object.keys(totalsByProductId)
    .map((productId) => {
      const product = productMap.get(productId);
      if (!product) return null;
      const quantitySold = totalsByProductId[productId];
      const revenue = quantitySold * product.sellingPrice;
      const profit = quantitySold * (product.sellingPrice - product.costPrice);
      return { product, quantitySold, revenue, profit };
    })
    .filter(Boolean)
    .sort((a, b) => b.quantitySold - a.quantitySold);

  const totalItemsSold = entries.reduce((sum, entry) => sum + entry.quantitySold, 0);
  const totalRevenue = entries.reduce((sum, entry) => sum + entry.revenue, 0);
  const totalProfit = entries.reduce((sum, entry) => sum + entry.profit, 0);

  return { entries, totalItemsSold, totalRevenue, totalProfit };
}

export function getTopSellingProducts(products, sales, limit = TOP_SELLING_LIMIT) {
  const { entries } = buildSalesBreakdown(sales, products);
  return entries.slice(0, limit);
}

export function getSoldProductsSummary(products, sales) {
  const { entries, totalItemsSold, totalRevenue, totalProfit } = buildSalesBreakdown(sales, products);
  return { soldProducts: entries, totalItemsSold, totalRevenue, totalProfit };
}

export function getDailySalesSummary(products, sales, dateStr) {
  const salesForDate = sales.filter((sale) => toDateKey(sale.date) === dateStr);
  const { entries, totalItemsSold, totalRevenue, totalProfit } = buildSalesBreakdown(salesForDate, products);
  return { dailyProducts: entries, totalItemsSold, totalRevenue, totalProfit };
}

export function calculateTotalInventoryValue(products) {
  return products.reduce((total, product) => total + product.costPrice * product.stock, 0);
}

/* ================= VOICE COMMAND PARSER ================= */
const NUMBER_WORDS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

const STOP_WORDS = new Set([
  "mark",
  "marked",
  "as",
  "sold",
  "sell",
  "sale",
  "sales",
  "reorder",
  "restock",
  "order",
  "refill",
  "item",
  "items",
  "product",
  "products",
  "unit",
  "units",
  "piece",
  "pieces",
  "pcs",
  "of",
  "the",
  "a",
  "an",
  "for",
  "to",
  "please",
  "today",
  "we",
  "i",
  "need",
  "want",
  "just",
]);

function normalizeText(text = "") {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularize(word) {
  if (word === "mice") return "mouse";
  if (word.endsWith("ies") && word.length > 3) return `${word.slice(0, -3)}y`;
  if (word.endsWith("s") && word.length > 3) return word.slice(0, -1);
  return word;
}

function extractQuantity(normalized) {
  const digitMatch = normalized.match(/\b(\d+)\b/);
  if (digitMatch) {
    const qty = Number(digitMatch[1]);
    if (qty > 0) return qty;
  }

  const tokens = normalized.split(" ");
  for (let i = 0; i < tokens.length; i += 1) {
    const val = NUMBER_WORDS[tokens[i]];
    if (val && val > 0) {
      // Handle compound words like "twenty five"
      const nextVal = NUMBER_WORDS[tokens[i + 1]];
      if (val >= 20 && nextVal && nextVal < 10) {
        return val + nextVal;
      }
      return val;
    }
  }
  return 1;
}

/**
 * Parses a spoken/typed voice message into a Sale or Reorder action + matched product.
 */
export function parseVoiceCommand(transcript, products = [], selectedTopic = "") {
  const normalized = normalizeText(transcript);
  if (!normalized) {
    return { actionType: "none", productId: "", quantity: 1 };
  }

  const hasSaleKeyword = /\b(sold|sell|sale|sales)\b/.test(normalized);
  const hasReorderKeyword = /\b(reorder|restock|order|refill)\b/.test(normalized);

  let actionType = "none";
  if (hasReorderKeyword && !hasSaleKeyword) {
    actionType = "reorder";
  } else if (hasSaleKeyword) {
    actionType = "sale";
  } else if (selectedTopic === "Sale Update") {
    actionType = "sale";
  } else if (selectedTopic === "Reorder Request") {
    actionType = "reorder";
  }

  const quantity = extractQuantity(normalized);
  const queryTokens = normalized
    .split(" ")
    .filter((t) => t && !STOP_WORDS.has(t) && !/^\d+$/.test(t) && !(t in NUMBER_WORDS))
    .map(singularize);

  let bestProduct = null;
  let bestScore = 0;

  for (const product of products) {
    const normName = normalizeText(product.name);
    if (!normName) continue;

    // Exact full-name substring match gets highest priority
    if (normalized.includes(normName)) {
      bestProduct = product;
      bestScore = 1000 + normName.length;
      break;
    }

    const nameTokens = normName.split(" ").filter(Boolean).map(singularize);
    let matches = 0;
    for (const token of nameTokens) {
      if (queryTokens.includes(token)) {
        matches += 1;
      }
    }

    if (matches > 0) {
      // Favor higher fraction of product words matched
      const score = matches * 10 + matches / nameTokens.length;
      if (score > bestScore) {
        bestScore = score;
        bestProduct = product;
      }
    }
  }

  return {
    actionType,
    productId: bestProduct ? bestProduct.id : "",
    quantity,
  };
}
