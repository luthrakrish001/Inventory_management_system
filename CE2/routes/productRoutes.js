const express = require("express");
const router = express.Router();
const {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
} = require("../controllers/productController");
const { optionalAuth } = require("../middleware/authMiddleware");
const { attachStoreContext } = require("../middleware/storeMiddleware");

router.use(optionalAuth, attachStoreContext);

// Products CRUD endpoints
router
  .route("/")
  .get(getProducts)
  .post(createProduct);

router
  .route("/:id")
  .get(getProductById)
  .put(updateProduct)
  .delete(deleteProduct);

module.exports = router;
