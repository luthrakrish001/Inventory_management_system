
import { createContext, useCallback, useContext, useRef, useState } from "react";

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState({
    visible: false,
    message: "",
    type: "",
    actionLabel: "",
    onAction: null,
  });
  const [runningAction, setRunningAction] = useState(false);
  const timerRef = useRef(null);

  

  const hideToast = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setToast((prev) => ({ ...prev, visible: false, onAction: null, actionLabel: "" }));
    setRunningAction(false);
  }, []);

  const showToast = useCallback(
    (message, type = "", options = {}) => {
      const { actionLabel = "", onAction = null, duration } = options;
      setRunningAction(false);
      setToast({
        visible: true,
        message,
        type,
        actionLabel,
        onAction,
      });

      if (timerRef.current) clearTimeout(timerRef.current);
      const ms = duration || (onAction ? 6500 : 2500);
      timerRef.current = setTimeout(() => {
        setToast((prev) => ({ ...prev, visible: false, onAction: null, actionLabel: "" }));
      }, ms);
    },
    []
  );

  const handleActionClick = async () => {
    if (!toast.onAction || runningAction) return;
    setRunningAction(true);
    const fn = toast.onAction;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    try {
      await fn();
    } finally {
      setRunningAction(false);
    }
  };

  const className = [
    "toast",
    toast.type ? `toast-${toast.type}` : "",
    toast.visible ? "" : "hidden",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <ToastContext.Provider value={{ showToast, hideToast }}>
      {children}
      <div id="toast" className={className}>
        <span className="toast-message">{toast.message}</span>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            className="toast-action-btn"
            onClick={handleActionClick}
            disabled={runningAction}
          >
            {runningAction ? "Undoing..." : toast.actionLabel}
          </button>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
