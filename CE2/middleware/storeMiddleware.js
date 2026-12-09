const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const Store = require("../models/Store");

function signStoreToken(store) {
  return jwt.sign(
    {
      storeId: store._id.toString(),
      userId: store.user ? store.user.toString() : null,
      type: "store_mpin",
    },
    process.env.JWT_SECRET || "fallback_secret_key",
    { expiresIn: "12h" }
  );
}

function verifyStoreToken(token, store, reqUser) {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || "fallback_secret_key");
    if (decoded.type !== "store_mpin") return false;
    if (decoded.storeId !== store._id.toString()) return false;
    if (reqUser && decoded.userId && decoded.userId !== reqUser._id.toString()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the active store from X-Store-Id header, storeId query, or body.
 * Validates store existence, ownership, and MPIN unlock token when configured.
 */
const attachStoreContext = async (req, res, next) => {
  try {
    const rawStoreId =
      req.headers["x-store-id"] ||
      req.query.storeId ||
      (req.body && req.body.storeId);

    if (!rawStoreId) {
      req.storeId = null;
      req.store = null;
      return next();
    }

    if (!mongoose.Types.ObjectId.isValid(rawStoreId)) {
      return res.status(400).json({
        success: false,
        error: "Invalid store ID",
      });
    }

    const store = await Store.findById(rawStoreId);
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
    return next();
  } catch (error) {
    return next(error);
  }
};

/**
 * Applies active store (or user fallback) filter onto a Mongoose query object.
 */
const applyStoreScope = (query, req) => {
  if (req.storeId) {
    query.store = req.storeId;
  } else if (req.user) {
    query.user = req.user._id;
  }
  return query;
};

module.exports = {
  attachStoreContext,
  applyStoreScope,
  signStoreToken,
  verifyStoreToken,
};
