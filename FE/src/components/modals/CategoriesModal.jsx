// Categories
import { useEffect, useState } from "react";
import { validateCategoryName } from "../../utils/inventory";
import { useToast } from "../../context/ToastContext";

export default function CategoriesModal({
  isOpen,
  categories,
  onClose,
  onAddCategory,
  onDeleteCategory,
}) {
  const { showToast } = useToast();
  const [newCategoryName, setNewCategoryName] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNewCategoryName("");
    setError("");
  }, [isOpen]);

  if (!isOpen) return null;

  const sortedCategories = [...categories].sort((a, b) => a.localeCompare(b));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const { isValid, error: validationError } = validateCategoryName(newCategoryName, categories);
    if (!isValid) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await onAddCategory(newCategoryName.trim());
      setNewCategoryName("");
      showToast("Category created.", "success");
    } catch (err) {
      setError(err.message || "Failed to add category to MongoDB");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (name) => {
    if (
      !window.confirm(
        `Delete category "${name}"? Products already using it will keep their existing value.`
      )
    ) {
      return;
    }
    try {
      await onDeleteCategory(name);
      showToast("Category deleted.", "success");
    } catch (err) {
      showToast(err.message || "Failed to delete category from MongoDB.", "error");
    }
  };

  return (
    <div id="categoriesModal" className="modal-overlay">
      <div className="modal modal-sm">
        <div className="modal-header">
          <h3>Manage Categories</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="categories-modal-body">
          <form id="categoryForm" onSubmit={handleSubmit} noValidate className="category-add-form">
            <div className="form-group">
              <label htmlFor="newCategoryName">New Category</label>
              <div className="category-add-row">
                <input
                  type="text"
                  id="newCategoryName"
                  placeholder="e.g. Electronics"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                />
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Adding..." : "Add"}
                </button>
              </div>
              <span className="error-text">{error}</span>
            </div>
          </form>

          {sortedCategories.length === 0 ? (
            <p id="categoriesEmptyState" className="empty-state">
              No categories yet. Add your first one above.
            </p>
          ) : (
            <ul id="categoriesList" className="categories-list">
              {sortedCategories.map((cat) => (
                <li key={cat} className="category-row">
                  <span>{cat}</span>
                  <button
                    type="button"
                    className="btn-icon-sm danger"
                    title="Delete category"
                    onClick={() => handleDelete(cat)}
                  >
                    &#128465;
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
