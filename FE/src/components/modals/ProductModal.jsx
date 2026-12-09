import { useEffect, useRef, useState } from "react";
import { readImageAsBase64, validateProduct } from "../../utils/inventory";
import { useToast } from "../../context/ToastContext";

function buildInitialSuppliers(editingProduct) {
  if (!editingProduct) return [{ name: "", unitPrice: "" }];
  if (Array.isArray(editingProduct.suppliers) && editingProduct.suppliers.length > 0) {
    return editingProduct.suppliers.map((s) => ({
      name: s.name || "",
      unitPrice:
        s.unitPrice !== undefined && s.unitPrice !== null ? String(s.unitPrice) : "",
    }));
  }
  if (editingProduct.dealer) {
    return [{ name: editingProduct.dealer, unitPrice: "" }];
  }
  return [{ name: "", unitPrice: "" }];
}

export default function ProductModal({
  isOpen,
  editingProduct,
  products,
  categories,
  onClose,
  onOpenCategories,
  onSave,
}) {
  const { showToast } = useToast();
  const fileInputRef = useRef(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [stock, setStock] = useState("");
  const [leadTime, setLeadTime] = useState("");
  const [safetyStock, setSafetyStock] = useState("");
  const [suppliersList, setSuppliersList] = useState([{ name: "", unitPrice: "" }]);
  const [selectedImageData, setSelectedImageData] = useState(null);
  const [previewSrc, setPreviewSrc] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setName(editingProduct.name ?? "");
      setCategory(editingProduct.category ?? "");
      setCostPrice(String(editingProduct.costPrice ?? ""));
      setSellingPrice(String(editingProduct.sellingPrice ?? ""));
      setStock(String(editingProduct.stock ?? ""));
      setLeadTime(String(editingProduct.leadTime ?? ""));
      setSafetyStock(String(editingProduct.safetyStock ?? ""));
      setSuppliersList(buildInitialSuppliers(editingProduct));
      setSelectedImageData(null);
      setPreviewSrc(editingProduct.image || "");
    } else {
      setName("");
      setCategory("");
      setCostPrice("");
      setSellingPrice("");
      setStock("");
      setLeadTime("");
      setSafetyStock("");
      setSuppliersList([{ name: "", unitPrice: "" }]);
      setSelectedImageData(null);
      setPreviewSrc("");
    }
    setErrors({});
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [isOpen, editingProduct]);

  if (!isOpen) return null;

  // Preserve deleted category if editing an existing product that still uses it
  const categoryOptions = [...categories];
  if (category && !categoryOptions.includes(category)) {
    categoryOptions.push(category);
    categoryOptions.sort((a, b) => a.localeCompare(b));
  }

  const handleImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64 = await readImageAsBase64(file);
      setSelectedImageData(base64);
      setPreviewSrc(base64);
    } catch {
      showToast("Could not read that image. Try a different file.", "error");
    }
  };

  const handleSupplierChange = (index, field, val) => {
    setSuppliersList((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: val } : row))
    );
  };

  const handleAddSupplierRow = () => {
    setSuppliersList((prev) => [...prev, { name: "", unitPrice: "" }]);
  };

  const handleRemoveSupplierRow = (index) => {
    setSuppliersList((prev) =>
      prev.length <= 1 ? [{ name: "", unitPrice: "" }] : prev.filter((_, i) => i !== index)
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedSuppliers = suppliersList
      .map((s) => ({
        name: s.name.trim(),
        unitPrice: s.unitPrice !== "" && !isNaN(s.unitPrice) ? Number(s.unitPrice) : null,
      }))
      .filter((s) => s.name !== "");

    const values = {
      name,
      category,
      costPrice,
      sellingPrice,
      stock,
      leadTime,
      safetyStock,
      dealer: cleanedSuppliers[0]?.name || "",
      suppliers: cleanedSuppliers,
    };

    const { isValid, errors: validationErrors } = validateProduct(
      values,
      products,
      editingProduct?.id || null
    );
    setErrors({});
    if (!isValid) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    try {
      await onSave(values, selectedImageData, editingProduct);
      onClose();
    } catch (err) {
      showToast(err.message || "Failed to save product in MongoDB.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="productModal" className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h3 id="productModalTitle">{editingProduct ? "Edit Product" : "Add Product"}</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <form id="productForm" onSubmit={handleSubmit} noValidate>
          <div className="form-grid">
            <div className="form-group form-group-photo">
              <label>Product Photo</label>
              <div
                className="photo-upload"
                id="photoUploadBox"
                onClick={() => fileInputRef.current?.click()}
              >
                {previewSrc ? (
                  <img id="photoPreview" src={previewSrc} alt="Preview" />
                ) : (
                  <span id="photoPlaceholder">Click to upload image</span>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                id="productImage"
                accept="image/*"
                className="hidden"
                onChange={handleImageSelect}
              />
            </div>

            <div className="form-group">
              <label htmlFor="productName">Product Name *</label>
              <input
                type="text"
                id="productName"
                placeholder="e.g. iPhone 18 Pro"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={errors.name ? "input-error" : ""}
              />
              <span className="error-text">{errors.name || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="productCategory">Category *</label>
              <div className="category-select-row">
                <select
                  id="productCategory"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={errors.category ? "input-error" : ""}
                >
                  <option value="">-- Select a category --</option>
                  {categoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn-icon-sm"
                  id="manageCategoriesFromProductBtn"
                  title="Manage Categories"
                  onClick={onOpenCategories}
                >
                  +
                </button>
              </div>
              <span className="error-text">{errors.category || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="productCP">Cost Price (₹) *</label>
              <input
                type="number"
                id="productCP"
                placeholder="0"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className={errors.costPrice ? "input-error" : ""}
              />
              <span className="error-text">{errors.costPrice || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="productSP">Selling Price (₹) *</label>
              <input
                type="number"
                id="productSP"
                placeholder="0"
                min="0"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className={errors.sellingPrice ? "input-error" : ""}
              />
              <span className="error-text">{errors.sellingPrice || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="productStock">Current Stock *</label>
              <input
                type="number"
                id="productStock"
                placeholder="0"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className={errors.stock ? "input-error" : ""}
              />
              <span className="error-text">{errors.stock || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="productLeadTime">Lead Time (days) *</label>
              <input
                type="number"
                id="productLeadTime"
                placeholder="0"
                min="0"
                value={leadTime}
                onChange={(e) => setLeadTime(e.target.value)}
                className={errors.leadTime ? "input-error" : ""}
              />
              <span className="error-text">{errors.leadTime || ""}</span>
            </div>

            <div className="form-group">
              <label htmlFor="productSafetyStock">Safety Stock *</label>
              <input
                type="number"
                id="productSafetyStock"
                placeholder="0"
                min="0"
                value={safetyStock}
                onChange={(e) => setSafetyStock(e.target.value)}
                className={errors.safetyStock ? "input-error" : ""}
              />
              <span className="error-text">{errors.safetyStock || ""}</span>
            </div>

            <div className="form-group form-group-suppliers">
              <div className="suppliers-label-row">
                <label>Bought From / Supplier Companies</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleAddSupplierRow}
                >
                  + Add Another Company
                </button>
              </div>
              <div className="suppliers-rows">
                {suppliersList.map((row, idx) => (
                  <div key={idx} className="supplier-input-row">
                    <input
                      type="text"
                      placeholder={`Company ${idx + 1} (e.g. Apple Distro)`}
                      value={row.name}
                      onChange={(e) => handleSupplierChange(idx, "name", e.target.value)}
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="Price ₹ (optional)"
                      value={row.unitPrice}
                      onChange={(e) => handleSupplierChange(idx, "unitPrice", e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-icon-sm danger"
                      title="Remove company"
                      onClick={() => handleRemoveSupplierRow(idx)}
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" id="saveProductBtn" disabled={saving}>
              {saving ? "Saving..." : editingProduct ? "Update Product" : "Save Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
