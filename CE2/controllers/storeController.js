const bcrypt = require("bcryptjs");
const Store = require("../models/Store");
const Product = require("../models/Product");
const Category = require("../models/Category");
const Sale = require("../models/Sale");
const Reorder = require("../models/Reorder");
const VoiceMessage = require("../models/VoiceMessage");
const { signStoreToken, verifyStoreToken } = require("../middleware/storeMiddleware");

const MPIN_REGEX = /^\d{4,6}$/;

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getUserOwnerFilter(req) {
  return req.user ? { user: req.user._id } : { user: null };
}

/**
 * Ensures the MPIN is 4-6 digits and NOT already used by any other store
 * belonging to the same user account.
 */
async function validateUniqueStoreMpin(mpin, ownerFilter, excludeStoreId = null) {
  const normalized = String(mpin || "").trim();
  if (!MPIN_REGEX.test(normalized)) {
    return { valid: false, error: "MPIN must be 4 to 6 numeric digits." };
  }

  const query = {
    ...ownerFilter,
    hasMpin: true,
    ...(excludeStoreId ? { _id: { $ne: excludeStoreId } } : {}),
  };

  const otherStoresWithMpin = await Store.find(query).select("+mpinHash");
  for (const other of otherStoresWithMpin) {
    if (other.mpinHash && (await bcrypt.compare(normalized, other.mpinHash))) {
      return {
        valid: false,
        error: `This MPIN is already used by "${other.name}". Please set a different MPIN for each store.`,
      };
    }
  }

  return { valid: true, mpin: normalized };
}

async function hashMpin(mpin) {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(String(mpin), salt);
}

/**
 * Ensures the user has at least one store ("Main Store") and attaches any
 * previously storeless records belonging to this user onto it.
 */
async function ensureDefaultStore(req) {
  const ownerFilter = getUserOwnerFilter(req);
  let stores = await Store.find(ownerFilter).sort({ isDefault: -1, createdAt: 1 });

  if (stores.length === 0) {
    const defaultStore = await Store.create({
      user: req.user ? req.user._id : null,
      name: "Main Store",
      location: "",
      isDefault: true,
    });

    const migrationFilter = {
      ...(req.user ? { user: req.user._id } : {}),
      $or: [{ store: null }, { store: { $exists: false } }],
    };

    await Promise.all([
      Product.updateMany(migrationFilter, { $set: { store: defaultStore._id } }),
      Category.updateMany(migrationFilter, { $set: { store: defaultStore._id } }),
      Sale.updateMany(migrationFilter, { $set: { store: defaultStore._id } }),
      Reorder.updateMany(migrationFilter, { $set: { store: defaultStore._id } }),
      VoiceMessage.updateMany(migrationFilter, { $set: { store: defaultStore._id } }),
    ]);

    stores = [defaultStore];
  }

  return stores;
}

/**
 * @desc    Get all stores for the logged-in account
 * @route   GET /api/stores
 * @access  Private (optionalAuth)
 */
const getStores = async (req, res, next) => {
  try {
    const stores = await ensureDefaultStore(req);
    res.status(200).json({
      success: true,
      count: stores.length,
      data: stores,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create a new store under the same account (with optional unique MPIN)
 * @route   POST /api/stores
 * @access  Private (optionalAuth)
 */
const createStore = async (req, res, next) => {
  try {
    const { name, location, mpin } = req.body;
    if (!name || name.trim() === "") {
      return res.status(400).json({
        success: false,
        error: "Store name is required",
      });
    }

    const trimmedName = name.trim();
    const ownerFilter = getUserOwnerFilter(req);

    const existing = await Store.findOne({
      ...ownerFilter,
      name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
    });
    if (existing) {
      return res.status(400).json({
        success: false,
        error: "You already have a store with this name",
      });
    }

    let hasMpin = false;
    let mpinHash = "";
    if (mpin !== undefined && String(mpin).trim() !== "") {
      const check = await validateUniqueStoreMpin(mpin, ownerFilter);
      if (!check.valid) {
        return res.status(400).json({
          success: false,
          error: check.error,
        });
      }
      hasMpin = true;
      mpinHash = await hashMpin(check.mpin);
    }

    const existingCount = await Store.countDocuments(ownerFilter);

    const store = await Store.create({
      user: req.user ? req.user._id : null,
      name: trimmedName,
      location: typeof location === "string" ? location.trim() : "",
      isDefault: existingCount === 0,
      hasMpin,
      mpinHash,
    });

    const storeToken = hasMpin ? signStoreToken(store) : null;

    res.status(201).json({
      success: true,
      message: "Store created successfully",
      data: store,
      ...(storeToken ? { storeToken } : {}),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update a store's name or location
 * @route   PUT /api/stores/:id
 * @access  Private (optionalAuth)
 */
const updateStore = async (req, res, next) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) {
      return res.status(404).json({
        success: false,
        error: "Store not found",
      });
    }

    if (
      req.user &&
      store.user &&
      store.user.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: "Not authorized to update this store",
      });
    }

    const { name, location } = req.body;
    if (name !== undefined) {
      if (!name || name.trim() === "") {
        return res.status(400).json({
          success: false,
          error: "Store name cannot be empty",
        });
      }
      const trimmedName = name.trim();
      const ownerFilter = getUserOwnerFilter(req);
      const duplicate = await Store.findOne({
        ...ownerFilter,
        _id: { $ne: store._id },
        name: { $regex: new RegExp(`^${escapeRegex(trimmedName)}$`, "i") },
      });
      if (duplicate) {
        return res.status(400).json({
          success: false,
          error: "You already have another store with this name",
        });
      }
      store.name = trimmedName;
    }

    if (location !== undefined) {
      store.location = typeof location === "string" ? location.trim() : "";
    }

    await store.save();

    res.status(200).json({
      success: true,
      message: "Store updated successfully",
      data: store,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Set, change, or remove a store's unique MPIN
 * @route   PUT /api/stores/:id/mpin
 * @access  Private (optionalAuth)
 */
const updateStoreMpin = async (req, res, next) => {
  try {
    const store = await Store.findById(req.params.id).select("+mpinHash");
    if (!store) {
      return res.status(404).json({
        success: false,
        error: "Store not found",
      });
    }

    if (
      req.user &&
      store.user &&
      store.user.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: "Not authorized to modify MPIN for this store",
      });
    }

    const { currentMpin, newMpin, removeMpin } = req.body;

    // If store already has an MPIN, verify currentMpin before changing or removing it
    if (store.hasMpin) {
      if (!currentMpin || !(await store.matchMpin(currentMpin))) {
        return res.status(401).json({
          success: false,
          error: "Current MPIN is incorrect",
        });
      }
    }

    if (removeMpin) {
      store.hasMpin = false;
      store.mpinHash = "";
      await store.save();
      return res.status(200).json({
        success: true,
        message: `MPIN removed from "${store.name}"`,
        data: store,
      });
    }

    const ownerFilter = getUserOwnerFilter(req);
    const check = await validateUniqueStoreMpin(newMpin, ownerFilter, store._id);
    if (!check.valid) {
      return res.status(400).json({
        success: false,
        error: check.error,
      });
    }

    store.hasMpin = true;
    store.mpinHash = await hashMpin(check.mpin);
    await store.save();

    const storeToken = signStoreToken(store);

    return res.status(200).json({
      success: true,
      message: `MPIN saved for "${store.name}"`,
      data: store,
      storeToken,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Verify a store's MPIN and issue an unlock token for this session
 * @route   POST /api/stores/:id/verify-mpin
 * @access  Private (optionalAuth)
 */
const verifyStoreMpin = async (req, res, next) => {
  try {
    const store = await Store.findById(req.params.id).select("+mpinHash");
    if (!store) {
      return res.status(404).json({
        success: false,
        error: "Store not found",
      });
    }

    if (
      req.user &&
      store.user &&
      store.user.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: "Not authorized to access this store",
      });
    }

    if (!store.hasMpin) {
      return res.status(200).json({
        success: true,
        verified: true,
        storeToken: signStoreToken(store),
      });
    }

    const { mpin } = req.body;
    if (!mpin || !(await store.matchMpin(mpin))) {
      return res.status(401).json({
        success: false,
        error: "Incorrect MPIN. Please try again.",
      });
    }

    return res.status(200).json({
      success: true,
      verified: true,
      storeToken: signStoreToken(store),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a store and its associated records
 * @route   DELETE /api/stores/:id
 * @access  Private (optionalAuth)
 */
const deleteStore = async (req, res, next) => {
  try {
    const store = await Store.findById(req.params.id);
    if (!store) {
      return res.status(404).json({
        success: false,
        error: "Store not found",
      });
    }

    if (
      req.user &&
      store.user &&
      store.user.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        success: false,
        error: "Not authorized to delete this store",
      });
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

    const ownerFilter = getUserOwnerFilter(req);
    const totalStores = await Store.countDocuments(ownerFilter);
    if (totalStores <= 1) {
      return res.status(400).json({
        success: false,
        error: "You must keep at least one store in your account",
      });
    }

    await Promise.all([
      Product.deleteMany({ store: store._id }),
      Category.deleteMany({ store: store._id }),
      Sale.deleteMany({ store: store._id }),
      Reorder.deleteMany({ store: store._id }),
      VoiceMessage.deleteMany({ store: store._id }),
    ]);

    await Store.findByIdAndDelete(store._id);

    if (store.isDefault) {
      const nextStore = await Store.findOne(ownerFilter).sort({ createdAt: 1 });
      if (nextStore) {
        nextStore.isDefault = true;
        await nextStore.save();
      }
    }

    res.status(200).json({
      success: true,
      message: "Store and its inventory deleted successfully",
      data: { id: req.params.id },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getStores,
  createStore,
  updateStore,
  updateStoreMpin,
  verifyStoreMpin,
  deleteStore,
};
