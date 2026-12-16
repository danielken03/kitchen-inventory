// ------------------------------------------------------------------
// The "Type it in" form for adding food to the pantry.
//
// Only the name is required. In the Firebase version you can also fill
// the form from a barcode number (Open Food Facts lookup).
//
// After saving, the form clears so you can add the next item right
// away (handy while unpacking groceries).
// ------------------------------------------------------------------
import { useState } from "react";
import backend from "@backend";
import Modal from "./Modal";
import PantryItemFields from "./PantryItemFields";
import { useData } from "../context/DataContext";
import { addPantryItem } from "../services/pantryService";
import { lookupBarcode, readBarcodeFromPhoto } from "../services/barcodeService";
import BarcodeScanner from "./BarcodeScanner";
import { emptyNutrition } from "../lib/nutrition.js";
import Icon from "./Icon";

export function emptyItem() {
  return {
    name: "",
    quantity: "1",
    unit: "count",
    category: "Other",
    productName: "",
    brand: "",
    barcode: "",
    nutrition: emptyNutrition(),
  };
}

export default function AddPantryItemModal({ onClose, startWithBarcode = false }) {
  const { uid } = useData();
  const [item, setItem] = useState(emptyItem);
  const [formKey, setFormKey] = useState(0); // changing this resets the fields
  const [saving, setSaving] = useState(false);
  const [lastAdded, setLastAdded] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    if (!item.name.trim()) return;

    setSaving(true);
    setError("");
    try {
      await addPantryItem(uid, item);
      setLastAdded(item.name.trim());
      setItem(emptyItem()); // clear the form for the next item
      setFormKey((key) => key + 1);
    } catch (err) {
      console.error(err);
      setError(err.message || "Couldn't save that item. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  /** Fills the form with what the barcode lookup found. */
  function handleBarcodeFound(found) {
    setItem({ ...emptyItem(), ...found });
    setFormKey((key) => key + 1);
  }

  return (
    <Modal title="Add to pantry" onClose={onClose}>
      <form onSubmit={handleSubmit} className="form">
        {lastAdded && <p className="success-text"><Icon name="check" size={18} /> Added {lastAdded}. Add another, or close when done.</p>}

        {backend.features.barcodeLookup && (
          <BarcodeLookup startOpen={startWithBarcode} onFound={handleBarcodeFound} />
        )}

        <PantryItemFields key={formKey} value={item} onChange={setItem} autoFocus={!startWithBarcode} startWithDetailsOpen={Boolean(item.productName)} />

        {error && <p className="error-text">{error}</p>}

        <div className="form__actions">
          <button type="button" className="button" onClick={onClose}>
            Done
          </button>
          <button type="submit" className="button button--primary" disabled={saving || !item.name.trim()}>
            {saving ? "Saving…" : "Add to pantry"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Fill the form from a barcode: scan it live with the camera (the main way),
 * read it from a photo, or type the digits under the bars.
 * Opened from "Scan a barcode", the camera starts right away.
 */
function BarcodeLookup({ startOpen, onFound }) {
  const [open, setOpen] = useState(startOpen);
  const [scanning, setScanning] = useState(startOpen);
  const [code, setCode] = useState("");
  const [status, setStatus] = useState(""); // a message shown under the field
  const [busy, setBusy] = useState(false);

  async function search(barcode) {
    setBusy(true);
    setStatus("Looking it up…");
    try {
      const found = await lookupBarcode(barcode);
      if (found) {
        onFound(found);
        setStatus(`Found: ${found.productName || found.name}. Check the details below.`);
      } else {
        setStatus("That barcode isn't in the database yet. Fill in the details yourself.");
      }
    } catch (err) {
      setStatus(err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleScanned(barcode) {
    setScanning(false);
    setCode(barcode);
    search(barcode);
  }

  async function handlePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so choosing the same photo again still works
    if (!file) return;
    const barcode = await readBarcodeFromPhoto(file).catch(() => null);
    if (!barcode) {
      setStatus("Couldn't find a barcode in that photo. Try closer, or type the numbers.");
      return;
    }
    handleScanned(barcode);
  }

  if (!open) {
    return (
      <button type="button" className="link-button" onClick={() => { setOpen(true); setScanning(true); }}>
        ▸ Fill in from a barcode
      </button>
    );
  }

  return (
    <div className="details-box">
      {scanning && <BarcodeScanner onFound={handleScanned} onClose={() => setScanning(false)} />}
      <div className="photo-buttons">
        <button type="button" className="button button--primary" onClick={() => setScanning(true)}>
          <Icon name="barcode" size={18} /> Scan with camera
        </button>
        <label className="button file-button">
          <Icon name="photo" size={18} /> From a photo
          <input type="file" accept="image/*" onChange={handlePhoto} />
        </label>
      </div>
      <label className="field" htmlFor="barcode-input">
        <span>Or type the number under the bars</span>
        <div className="add-bar add-bar--tight">
          <input
            id="barcode-input"
            inputMode="numeric"
            placeholder="e.g. 078742351858"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <button type="button" className="button" disabled={busy || code.replace(/\D/g, "").length < 8} onClick={() => search(code)}>
            Look up
          </button>
        </div>
      </label>
      {status && <p className="muted small">{status}</p>}
    </div>
  );
}
