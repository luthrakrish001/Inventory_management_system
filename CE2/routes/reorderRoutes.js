const express = require("express");
const router = express.Router();
const {
  placeReorder,
  getReorders,
  updateReorderStatus,
  deleteReorder,
} = require("../controllers/reorderController");
const { optionalAuth } = require("../middleware/authMiddleware");
const { attachStoreContext } = require("../middleware/storeMiddleware");

router.use(optionalAuth, attachStoreContext);

router
  .route("/")
  .get(getReorders)
  .post(placeReorder);

router
  .route("/:id")
  .put(updateReorderStatus)
  .delete(deleteReorder);

module.exports = router;
