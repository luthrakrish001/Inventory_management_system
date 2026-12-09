const express = require("express");
const router = express.Router();
const { getDashboardAnalytics } = require("../controllers/analyticsController");
const { optionalAuth } = require("../middleware/authMiddleware");
const { attachStoreContext } = require("../middleware/storeMiddleware");

router.get("/dashboard", optionalAuth, attachStoreContext, getDashboardAnalytics);

module.exports = router;
