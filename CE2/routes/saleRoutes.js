const express = require("express");
const router = express.Router();
const {
  recordSale,
  getSales,
  getSalesByProduct,
  deleteSale,
} = require("../controllers/saleController");
const { optionalAuth } = require("../middleware/authMiddleware");
const { attachStoreContext } = require("../middleware/storeMiddleware");

router.use(optionalAuth, attachStoreContext);

router
  .route("/")
  .get(getSales)
  .post(recordSale);

router.get("/product/:productId", getSalesByProduct);

router.route("/:id").delete(deleteSale);

module.exports = router;
