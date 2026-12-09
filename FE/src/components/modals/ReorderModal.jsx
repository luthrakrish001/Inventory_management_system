import { useEffect, useMemo, useState } from "react";
import {
  addDaysToDate,
  formatDateForDisplay,
  getTodayDate,
  randomInt,
  validateReorder,
} from "../../utils/inventory";
import { useToast } from "../../context/ToastContext";

export default function ReorderModal({ isOpen, product, forecast, onClose, onPlaceReorder }) {
  const { showToast } = useToast();
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState("");
  const [customSupplier, setCustomSupplier] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const supplierOptions = useMemo(() => {
    if (!product) return [];
    const list =
      Array.isArray(product.suppliers) && product.suppliers.length > 0
        ? product.suppliers.map((s) => ({
            name: s.name,
            unitPrice:
              s.unitPrice !== undefined && s.unitPrice !== null
                ? Number(s.unitPrice)
                : Number(product.costPrice) || 0,
          }))
        : product.dealer
          ? [{ name: product.dealer, unitPrice: Number(product.costPrice) || 0 }]
          : [];
    return list;
  }, [product]);

  useEffect(() => {
    if (!isOpen || !product) return;
    const reorderPoint = forecast ? forecast.reorderPoint : product.safetyStock;
    const suggested = Math.max(Math.ceil(reorderPoint - product.stock + product.safetyStock), 1);
    setQuantity(String(suggested));
    setExpectedDate(addDaysToDate(getTodayDate(), randomInt(1, 7)));
    setNotes("");
    setErrors({});
    setCustomSupplier("");

    if (supplierOptions.length > 0) {
      setSelectedSupplier(supplierOptions[0].name);
      setUnitPrice(String(supplierOptions[0].unitPrice));
    } else {
      setSelectedSupplier("__custom__");
      setUnitPrice(String(Number(product.costPrice) || 0));
    }
  }, [isOpen, product, forecast, supplierOptions]);

  if (!isOpen || !product) return null;

  const resolvedDealer =
    selectedSupplier === "__custom__" ? customSupplier.trim() : selectedSupplier;
  const numericPrice = Number(unitPrice) || 0;
  const totalBill = (Number(quantity) || 0) * numericPrice;

  const handleChooseSupplier = (option) => {
    setSelectedSupplier(option.name);
    setUnitPrice(String(option.unitPrice));
    setErrors((prev) => ({ ...prev, dealer: "" }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const values = {
      quantity,
      unitPrice: numericPrice,
      dealer: resolvedDealer,
      expectedDate,
      notes,
    };

    const { isValid, errors: validationErrors } = validateReorder(values);
    if (!resolvedDealer) {
      validationErrors.dealer = "Please select or enter a company name to order from.";
    }

    setErrors({});
    if (!isValid || validationErrors.dealer) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      await onPlaceReorder(product.id, values);
      onClose();
    } catch (err) {
      showToast(err.message || "Failed to place reorder in MongoDB.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="reorderModal" className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h3>Reorder Product</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <form id="reorderForm" onSubmit={handleSubmit} noValidate>
          <div className="reorder-product-banner">
            <div>
              <strong>{product.name}</strong>
              <span className="reorder-stock-sub">Current stock: {product.stock} unit(s)</span>
            </div>
            <span className="product-category">{product.category}</span>
          </div>

          <div className="form-group">
            <label>Order From (Select Company / Supplier) *</label>

            {supplierOptions.length > 0 && (
              <div className="reorder-supplier-cards">
                {supplierOptions.map((opt) => {
                  const isSelected = selectedSupplier === opt.name;
                  return (
                    <button
                      key={opt.name}
                      type="button"
                      className={`reorder-supplier-card ${isSelected ? "active" : ""}`}
                      onClick={() => handleChooseSupplier(opt)}
                    >
                      <span className="reorder-supplier-name">{opt.name}</span>
                      <span className="reorder-supplier-price mono">
                        ₹{opt.unitPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })} /
                        unit
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`reorder-supplier-card ${
                    selectedSupplier === "__custom__" ? "active" : ""
                  }`}
                  onClick={() => {
                    setSelectedSupplier("__custom__");
                    setUnitPrice(String(Number(product.costPrice) || 0));
                  }}
                >
                  <span className="reorder-supplier-name">+ Other Company</span>
                  <span className="reorder-supplier-price">Enter new supplier</span>
                </button>
              </div>
            )}

            {(selectedSupplier === "__custom__" || supplierOptions.length === 0) && (
              <input
                type="text"
                id="reorderCustomSupplier"
                className="reorder-custom-supplier-input"
                placeholder="Enter company / supplier name (e.g. Apple Distro)"
                value={customSupplier}
                onChange={(e) => {
                  setCustomSupplier(e.target.value);
                  setErrors((prev) => ({ ...prev, dealer: "" }));
                }}
              />
            )}

            <span className="error-text">{errors.dealer || ""}</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="reorderQuantity">Quantity to Reorder *</label>
              <input
                type="number"
                id="reorderQuantity"
                placeholder="0"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
              <span className="error-text">{errors.quantity || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="reorderUnitPrice">Unit Price (₹) *</label>
              <input
                type="number"
                id="reorderUnitPrice"
                min="0"
                step="0.01"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
              />
              <span className="error-text">{errors.unitPrice || ""}</span>
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="reorderExpectedDate">Expected Delivery Date</label>
            <input
              type="text"
              id="reorderExpectedDate"
              value={expectedDate ? formatDateForDisplay(expectedDate) : ""}
              disabled
            />
          </div>

          <div className="form-group">
            <label htmlFor="reorderNotes">Notes</label>
            <textarea
              id="reorderNotes"
              rows={2}
              placeholder="Optional — e.g. delivery instructions"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            ></textarea>
          </div>

          <div className="reorder-total-bill">
            <span className="reorder-total-bill-label">
              Total Bill{resolvedDealer ? ` (${resolvedDealer})` : ""}
            </span>
            <span className="reorder-total-bill-value" id="reorderTotalBill">
              ₹{totalBill.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </span>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Placing..." : "Place Reorder"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
