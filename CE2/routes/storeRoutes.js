const express = require("express");
const router = express.Router();
const {
  getStores,
  createStore,
  updateStore,
  updateStoreMpin,
  verifyStoreMpin,
  deleteStore,
} = require("../controllers/storeController");
const { optionalAuth } = require("../middleware/authMiddleware");

router
  .route("/")
  .get(optionalAuth, getStores)
  .post(optionalAuth, createStore);

router
  .route("/:id")
  .put(optionalAuth, updateStore)
  .delete(optionalAuth, deleteStore);

router.put("/:id/mpin", optionalAuth, updateStoreMpin);
router.post("/:id/verify-mpin", optionalAuth, verifyStoreMpin);

module.exports = router;
