// ------------------------------------------------------------------
// A pop-up window. Used for adding pantry items, package details, and
// the "Finished cooking" checklist.
//
// Usage:
//   <Modal title="Add item" onClose={() => setOpen(false)}>
//     ...content...
//   </Modal>
// ------------------------------------------------------------------
import { useEffect } from "react";
import Icon from "./Icon";

export default function Modal({ title, onClose, children, footer }) {
  // Close when the Escape key is pressed.
  useEffect(() => {
    function handleKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  return (
    // Clicking the dark background closes the modal...
    <div className="modal-backdrop" onClick={onClose}>
      {/* ...but clicking inside the white panel does not. */}
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal__header">
          <h2>{title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <Icon name="x" size={20} />
          </button>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>
  );
}
