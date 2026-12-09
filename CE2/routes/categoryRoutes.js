const express = require("express");
const router = express.Router();
const {
  getCategories,
  createCategory,
  deleteCategory,
} = require("../controllers/categoryController");
const { optionalAuth } = require("../middleware/authMiddleware");
const { attachStoreContext } = require("../middleware/storeMiddleware");

router.use(optionalAuth, attachStoreContext);

router
  .route("/")
  .get(getCategories)
  .post(createCategory);

router.route("/:id").delete(deleteCategory);

module.exports = router;
