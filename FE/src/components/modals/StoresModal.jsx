import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";

export default function StoresModal({
  isOpen,
  stores,
  activeStoreId,
  onClose,
  onSelectStore,
  onCreateStore,
  onRenameStore,
  onUpdateStoreMpin,
  onDeleteStore,
}) {
  const { showToast } = useToast();

  const [newName, setNewName] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newStoreMpin, setNewStoreMpin] = useState("");
  const [showNewMpin, setShowNewMpin] = useState(false);
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [mpinStoreId, setMpinStoreId] = useState(null);
  const [currentMpin, setCurrentMpin] = useState("");
  const [nextMpin, setNextMpin] = useState("");
  const [mpinError, setMpinError] = useState("");
  const [savingMpin, setSavingMpin] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setNewName("");
      setNewLocation("");
      setNewStoreMpin("");
      setShowNewMpin(false);
      setFormError("");
      setEditingId(null);
      setMpinStoreId(null);
      setCurrentMpin("");
      setNextMpin("");
      setMpinError("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError("");
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError("Store name is required.");
      return;
    }

    const cleanedMpin = newStoreMpin.trim();
    if (cleanedMpin && !/^\d{4,6}$/.test(cleanedMpin)) {
      setFormError("Store MPIN must be 4 to 6 numeric digits.");
      return;
    }

    setCreating(true);
    try {
      await onCreateStore({
        name: trimmed,
        location: newLocation.trim(),
        ...(cleanedMpin ? { mpin: cleanedMpin } : {}),
      });
      setNewName("");
      setNewLocation("");
      setNewStoreMpin("");
      showToast(
        cleanedMpin
          ? `Store "${trimmed}" created with its own MPIN.`
          : `Store "${trimmed}" created and selected.`,
        "success"
      );
    } catch (err) {
      setFormError(err.message || "Failed to create store.");
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = (store) => {
    setMpinStoreId(null);
    setEditingId(store.id);
    setEditName(store.name);
    setEditLocation(store.location || "");
  };

  const handleSaveEdit = async (storeId) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      showToast("Store name cannot be empty.", "error");
      return;
    }
    setSavingEdit(true);
    try {
      await onRenameStore(storeId, { name: trimmed, location: editLocation.trim() });
      setEditingId(null);
      showToast("Store updated.", "success");
    } catch (err) {
      showToast(err.message || "Failed to update store.", "error");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenMpinForm = (store) => {
    setEditingId(null);
    setMpinStoreId(mpinStoreId === store.id ? null : store.id);
    setCurrentMpin("");
    setNextMpin("");
    setMpinError("");
  };

  const handleSaveMpin = async (store) => {
    setMpinError("");
    if (store.hasMpin && !/^\d{4,6}$/.test(currentMpin.trim())) {
      setMpinError("Enter the current 4-6 digit MPIN.");
      return;
    }
    if (!/^\d{4,6}$/.test(nextMpin.trim())) {
      setMpinError("New MPIN must be 4 to 6 numeric digits.");
      return;
    }

    setSavingMpin(true);
    try {
      await onUpdateStoreMpin(store.id, {
        ...(store.hasMpin ? { currentMpin: currentMpin.trim() } : {}),
        newMpin: nextMpin.trim(),
      });
      setMpinStoreId(null);
      setCurrentMpin("");
      setNextMpin("");
      showToast(`Unique MPIN saved for "${store.name}".`, "success");
    } catch (err) {
      setMpinError(err.message || "Failed to save MPIN.");
    } finally {
      setSavingMpin(false);
    }
  };

  const handleRemoveMpin = async (store) => {
    setMpinError("");
    if (!/^\d{4,6}$/.test(currentMpin.trim())) {
      setMpinError("Enter the current MPIN to remove it.");
      return;
    }

    setSavingMpin(true);
    try {
      await onUpdateStoreMpin(store.id, {
        currentMpin: currentMpin.trim(),
        removeMpin: true,
      });
      setMpinStoreId(null);
      setCurrentMpin("");
      setNextMpin("");
      showToast(`MPIN removed from "${store.name}".`, "success");
    } catch (err) {
      setMpinError(err.message || "Failed to remove MPIN.");
    } finally {
      setSavingMpin(false);
    }
  };

  const handleDelete = async (store) => {
    if (stores.length <= 1) {
      showToast("You must keep at least one store.", "error");
      return;
    }
    if (
      !window.confirm(
        `Delete "${store.name}"? All products, sales, categories, and voice notes in this store will be removed.`
      )
    ) {
      return;
    }
    try {
      await onDeleteStore(store.id);
      showToast(`Store "${store.name}" deleted.`, "success");
    } catch (err) {
      showToast(err.message || "Failed to delete store.", "error");
    }
  };

  return (
    <div id="storesModal" className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h3>My Stores &amp; MPINs</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <div className="modal-body">
        <p className="voice-helper-text">
          Manage all your stores under one account. Each store can have its own{" "}
          <strong>unique 4&ndash;6 digit MPIN</strong> (different MPIN for each store).
        </p>

        <form onSubmit={handleCreate} className="store-create-form" noValidate>
          <div className="store-create-grid-3">
            <div className="form-group">
              <label htmlFor="newStoreName">New Store Name *</label>
              <input
                type="text"
                id="newStoreName"
                placeholder="e.g. Downtown Branch"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="newStoreLocation">Location (optional)</label>
              <input
                type="text"
                id="newStoreLocation"
                placeholder="e.g. Main Market"
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
              />
            </div>
            <div className="form-group">
              <label htmlFor="newStoreMpin">Store MPIN (4-6 digits)</label>
              <div className="password-field-wrapper">
                <input
                  type={showNewMpin ? "text" : "password"}
                  inputMode="numeric"
                  maxLength={6}
                  id="newStoreMpin"
                  placeholder="Optional"
                  value={newStoreMpin}
                  onChange={(e) => setNewStoreMpin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <button
                  type="button"
                  className="toggle-password-btn"
                  onClick={() => setShowNewMpin((prev) => !prev)}
                  aria-label={showNewMpin ? "Hide MPIN" : "Show MPIN"}
                >
                  {showNewMpin ? "🙈" : "👁️"}
                </button>
              </div>
            </div>
          </div>
          {formError && <span className="error-text">{formError}</span>}
          <div className="store-create-actions">
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? "Creating..." : "+ Add Store"}
            </button>
          </div>
        </form>

        <ul className="stores-list">
          {stores.map((store) => {
            const isActive = store.id === activeStoreId;
            const isEditing = editingId === store.id;
            const isEditingMpin = mpinStoreId === store.id;

            return (
              <li key={store.id} className={`store-row-wrap ${isActive ? "active" : ""}`}>
                <div className="store-row">
                  {isEditing ? (
                    <div className="store-edit-fields">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Store name"
                      />
                      <input
                        type="text"
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        placeholder="Location (optional)"
                      />
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(store.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="store-row-info">
                        <div className="store-row-title">
                          <span>{store.name}</span>
                          {isActive && <span className="badge badge-healthy">Active</span>}
                          {store.hasMpin && (
                            <span className="badge badge-mpin">🔒 MPIN</span>
                          )}
                        </div>
                        {store.location && (
                          <span className="store-row-location">{store.location}</span>
                        )}
                      </div>
                      <div className="row-actions">
                        {!isActive && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => {
                              onSelectStore(store.id);
                              onClose();
                            }}
                          >
                            Switch
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title={store.hasMpin ? "Change or remove MPIN" : "Set MPIN"}
                          onClick={() => handleOpenMpinForm(store)}
                        >
                          🔑 {store.hasMpin ? "MPIN" : "Set MPIN"}
                        </button>
                        <button
                          type="button"
                          className="btn-icon-sm primary"
                          title="Rename store"
                          onClick={() => handleStartEdit(store)}
                        >
                          &#9998;
                        </button>
                        {stores.length > 1 && (
                          <button
                            type="button"
                            className="btn-icon-sm danger"
                            title="Delete store"
                            onClick={() => handleDelete(store)}
                          >
                            &#128465;
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>

                {isEditingMpin && (
                  <div className="store-mpin-panel">
                    <div className="store-mpin-fields">
                      {store.hasMpin && (
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="Current MPIN"
                          value={currentMpin}
                          onChange={(e) =>
                            setCurrentMpin(e.target.value.replace(/\D/g, "").slice(0, 6))
                          }
                        />
                      )}
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="New MPIN (4-6 digits)"
                        value={nextMpin}
                        onChange={(e) =>
                          setNextMpin(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={savingMpin}
                        onClick={() => handleSaveMpin(store)}
                      >
                        {savingMpin ? "Saving..." : "Save MPIN"}
                      </button>
                      {store.hasMpin && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={savingMpin}
                          onClick={() => handleRemoveMpin(store)}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    {mpinError && <span className="error-text">{mpinError}</span>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        </div>
      </div>
    </div>
  );
}
