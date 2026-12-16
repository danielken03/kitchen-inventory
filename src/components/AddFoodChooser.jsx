// ------------------------------------------------------------------
// The menu that opens from "+ Add food": pick how to add groceries.
// ------------------------------------------------------------------
import { useNavigate } from "react-router-dom";
import backend from "@backend";
import Modal from "./Modal";
import Icon from "./Icon";

export default function AddFoodChooser({ onClose, onTypeIn, onBarcode }) {
  const navigate = useNavigate();

  const options = [
    backend.features.aiScan && {
      icon: "receipt",
      title: "Scan a receipt",
      text: "Take a photo of your receipt. Everything on it is read for you to check.",
      action: () => navigate("/scan/receipt"),
    },
    backend.features.barcodeLookup && {
      icon: "barcode",
      title: "Scan a barcode",
      text: "Point your camera at the barcode. Fills in the product, size and nutrition.",
      action: onBarcode,
    },
    {
      icon: "pencil",
      title: "Type it in",
      text: "Add items by hand. Best for produce and quick additions.",
      action: onTypeIn,
    },
  ].filter(Boolean);

  return (
    <Modal title="Add food" onClose={onClose}>
      <div className="choice-list">
        {options.map((option) => (
          <button
            key={option.title}
            className="choice"
            onClick={() => {
              onClose();
              option.action();
            }}
          >
            <span className="choice__icon">
              <Icon name={option.icon} size={22} />
            </span>
            <span className="choice__text">
              <strong>{option.title}</strong>
              <span className="muted small">{option.text}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}
