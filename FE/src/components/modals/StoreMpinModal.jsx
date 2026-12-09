import { useEffect, useRef, useState } from "react";

export default function StoreMpinModal({
  store,
  canCancel = false,
  onVerify,
  onCancel,
  onOpenStores,
}) {
  const [mpin, setMpin] = useState("");
  const [showMpin, setShowMpin] = useState(false);
  const [error, setError] = useState("");
  const [verifying, setVerifying] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!store) return;
    setMpin("");
    setShowMpin(false);
    setError("");
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [store]);

  if (!store) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const cleaned = mpin.trim();
    if (!/^\d{4,6}$/.test(cleaned)) {
      setError("Enter the 4 to 6 digit numeric MPIN.");
      return;
    }

    setVerifying(true);
    try {
      await onVerify(store, cleaned);
    } catch (err) {
      setError(err.message || "Incorrect MPIN. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div id="storeMpinModal" className="modal-overlay">
      <div className="modal modal-sm">
        <div className="modal-header">
          <h3>Unlock Store</h3>
          {canCancel && (
            <button type="button" className="modal-close" onClick={onCancel}>
              &times;
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <p className="voice-helper-text">
            <strong>{store.name}</strong> is protected by its own MPIN. Enter this store&apos;s
            4&ndash;6 digit MPIN to view or manage its inventory.
          </p>

          <div className="form-group">
            <label htmlFor="unlockStoreMpinInput">Store MPIN *</label>
            <div className="password-field-wrapper">
              <input
                ref={inputRef}
                type={showMpin ? "text" : "password"}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                id="unlockStoreMpinInput"
                placeholder="Enter 4-6 digit MPIN"
                value={mpin}
                onChange={(e) => setMpin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className={error ? "input-error" : ""}
              />
              <button
                type="button"
                className="toggle-password-btn"
                onClick={() => setShowMpin((prev) => !prev)}
                aria-label={showMpin ? "Hide MPIN" : "Show MPIN"}
              >
                {showMpin ? "🙈" : "👁️"}
              </button>
            </div>
            <span className="error-text">{error}</span>
          </div>

          <div className="modal-footer mpin-modal-footer">
            {onOpenStores && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onOpenStores}
              >
                Switch Store
              </button>
            )}
            <div className="row-actions">
              {canCancel && (
                <button type="button" className="btn btn-ghost" onClick={onCancel}>
                  Cancel
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={verifying}>
                {verifying ? "Verifying..." : "Unlock Store"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
