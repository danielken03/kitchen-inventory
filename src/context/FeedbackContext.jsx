// ------------------------------------------------------------------
// Two ways the app talks back to you, available on every page:
//
//   const confirm = useConfirm();
//   if (await confirm({ title: "Delete recipe?", confirmLabel: "Delete", danger: true })) { ... }
//
//   const toast = useToast();
//   toast("Added 3 items to your pantry");
//   toast("Couldn't save that", { error: true });
//
// Why not the browser's built-in confirm() and alert() pop-ups?
// They look different on every phone, and some places (including the
// hosted copy on claude.ai) block them completely. These are drawn by
// the app itself, so they always work and match the design.
// ------------------------------------------------------------------
import { createContext, useCallback, useContext, useRef, useState } from "react";
import Modal from "../components/Modal";

const FeedbackContext = createContext(null);

export function FeedbackProvider({ children }) {
  const [dialog, setDialog] = useState(null); // the open confirm dialog, if any
  const [toasts, setToasts] = useState([]); // small messages at the bottom
  const nextToastId = useRef(1);

  /** Opens a confirm dialog and waits for the answer (true = confirmed). */
  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        setDialog({ ...options, resolve });
      }),
    []
  );

  function closeDialog(answer) {
    dialog?.resolve(answer);
    setDialog(null);
  }

  /** Shows a short message for a few seconds. */
  const toast = useCallback((message, { error = false } = {}) => {
    const id = nextToastId.current++;
    setToasts((current) => [...current, { id, message, error }]);
    setTimeout(() => setToasts((current) => current.filter((t) => t.id !== id)), error ? 6000 : 3500);
  }, []);

  return (
    <FeedbackContext.Provider value={{ confirm, toast }}>
      {children}

      {dialog && (
        <Modal
          title={dialog.title}
          onClose={() => closeDialog(false)}
          footer={
            <>
              <button className="button" onClick={() => closeDialog(false)}>
                {dialog.cancelLabel || "Cancel"}
              </button>
              <button
                className={`button ${dialog.danger ? "button--danger" : "button--primary"}`}
                onClick={() => closeDialog(true)}
                autoFocus
              >
                {dialog.confirmLabel || "OK"}
              </button>
            </>
          }
        >
          {dialog.message && <p>{dialog.message}</p>}
        </Modal>
      )}

      {/* aria-live makes screen readers announce new messages */}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.error ? "toast--error" : ""}`}>
            {t.message}
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
}

export function useConfirm() {
  return useContext(FeedbackContext).confirm;
}

export function useToast() {
  return useContext(FeedbackContext).toast;
}
