import { useEffect, useState } from "react";
import { getTodayDate, validateSale } from "../../utils/inventory";
import { useToast } from "../../context/ToastContext";

export default function SaleModal({ isOpen, products, onClose, onRecordSale }) {
  const { showToast } = useToast();
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [date, setDate] = useState(getTodayDate());
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setProductId("");
    setQuantity("");
    setDate(getTodayDate());
    setErrors({});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const values = { productId, quantity, date };
    const { isValid, errors: validationErrors } = validateSale(values, products);
    setErrors({});
    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    setSubmitting(true);
    try {
      await onRecordSale(values);
      onClose();
    } catch (err) {
      showToast(err.message || "Failed to record sale in MongoDB.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="saleModal" className="modal-overlay">
      <div className="modal modal-sm">
        <div className="modal-header">
          <h3>Record a Sale</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <form id="saleForm" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="saleProduct">Product *</label>
            <select
              id="saleProduct"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
            >
              <option value="">-- Select a product --</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name} ({product.stock} in stock)
                </option>
              ))}
            </select>
            <span className="error-text">{errors.productId || ""}</span>
          </div>

          <div className="form-group">
            <label htmlFor="saleQuantity">Quantity Sold *</label>
            <input
              type="number"
              id="saleQuantity"
              placeholder="0"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <span className="error-text">{errors.quantity || ""}</span>
          </div>

          <div className="form-group">
            <label htmlFor="saleDate">Date *</label>
            <input
              type="date"
              id="saleDate"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Recording..." : "Record Sale"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
