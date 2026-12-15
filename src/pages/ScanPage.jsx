// ------------------------------------------------------------------
// Scanning with AI, in three steps:
//
//   1. "pick"    -> take or choose a photo
//   2. "reading" -> the AI reads it
//   3. "review"  -> you check every item, fix anything wrong, untick
//                   anything you don't want, and save
//
// The same page does both kinds of scan:
//   /scan/receipt -> many items from a store receipt
//   /scan/label   -> one product from its label (with nutrition facts)
//
// Nothing is saved until you press "Add to pantry" on the review step,
// so a misread receipt never puts wrong data in your pantry.
//
// Receipt fixes are remembered: if you change an item's name or category
// before saving, the app saves "this receipt line means this item" to
// your account and uses it on every later scan (lib/receiptCorrections.js).
// ------------------------------------------------------------------
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useToast } from "../context/FeedbackContext";
import { scanLabel, scanReceipt } from "../services/scanService";
import { addPantryItems } from "../services/pantryService";
import { saveCorrections } from "../services/correctionService";
import { findCorrections } from "../lib/receiptCorrections.js";
import { useAuth } from "../context/AuthContext";
import backend from "@backend";
import PantryItemFields from "../components/PantryItemFields";
import { emptyItem } from "../components/AddPantryItemModal";
import Icon from "../components/Icon";

// Most photos one receipt can be split into. Each photo is read at full
// detail, so 4 sections cover even a very long receipt.
const MAX_RECEIPT_PHOTOS = 4;

// The hosted copy on claude.ai can't open the camera, so there it only
// offers a photo from the camera roll (see PhotoButtons below).
const CAMERA_TIP = backend.features.camera
  ? ""
  : "Take the photo with your phone's camera first, then choose it here.";

const TEXT = {
  receipt: {
    title: "Scan a receipt",
    intro: "Lay the receipt flat in good light. Long receipt? Take it in sections from top to bottom, overlapping a little, and add each one before reading.",
    reading: "Reading your receipt…",
  },
  label: {
    title: "Scan a product label",
    intro: "Take a photo of the package. Include the Nutrition Facts panel if you want calories, protein and the rest filled in.",
    reading: "Reading the label…",
  },
};

export default function ScanPage() {
  const { mode } = useParams(); // "receipt" or "label"
  const kind = mode === "label" ? "label" : "receipt";
  const text = TEXT[kind];

  const navigate = useNavigate();
  const toast = useToast();
  const { uid, pantryGroups, correctionMap } = useData();
  const { user } = useAuth();

  const [step, setStep] = useState("pick"); // "pick" | "reading" | "review"
  const [error, setError] = useState("");
  const [items, setItems] = useState([]); // the review list (what you edit)
  const [scannedItems, setScannedItems] = useState([]); // the same list as scanned, to spot your fixes
  const [store, setStore] = useState(null);
  const [saving, setSaving] = useState(false);

  // Receipts: the photos (sections) added so far, each { file, previewUrl }.
  const [photos, setPhotos] = useState([]);

  // Free the photo previews' memory when leaving the page. (A ref always
  // holds the latest list, so the clean-up sees photos added later.)
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), []);

  /** Receipts: adds the chosen photo(s) as the next section(s). */
  function handleAddReceiptPhotos(event) {
    const files = [...(event.target.files || [])];
    event.target.value = ""; // so picking the same photo again still triggers this
    if (files.length === 0) return;

    setError("");
    const room = MAX_RECEIPT_PHOTOS - photos.length;
    if (files.length > room) setError(`One receipt can have up to ${MAX_RECEIPT_PHOTOS} photos.`);
    const added = files.slice(0, room).map((file) => ({ file, previewUrl: URL.createObjectURL(file) }));
    setPhotos((current) => [...current, ...added]);
  }

  function removeReceiptPhoto(index) {
    URL.revokeObjectURL(photos[index].previewUrl);
    setPhotos((current) => current.filter((_, i) => i !== index));
  }

  /** Labels: reading starts as soon as the photo is chosen. */
  function handleLabelPhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) readPhotos([file]);
  }

  async function readPhotos(files) {
    setError("");
    setStep("reading");
    const knownNames = pantryGroups.map((group) => group.name);

    try {
      if (kind === "receipt") {
        const result = await scanReceipt(files, knownNames, correctionMap);
        if (result.items.length === 0) throw new Error("No grocery items were found in that photo. Try a clearer, closer photo of the receipt.");
        setItems(result.items);
        setScannedItems(result.items);
        setStore(result.store);
      } else {
        const item = await scanLabel(files[0], knownNames);
        if (!item) throw new Error("Couldn't tell what product that is. Try a photo that shows the product name.");
        setItems([item]);
        setScannedItems([item]);
      }
      setStep("review");
    } catch (err) {
      console.error(err);
      setError(err.message || "That didn't work. Please try again.");
      setStep("pick");
    }
  }

  function updateItem(index, newValue) {
    setItems((current) => current.map((item, i) => (i === index ? newValue : item)));
  }

  function addMissedItem() {
    setItems((current) => [...current, { ...emptyItem(), include: true, isFood: true }]);
  }

  const chosen = items.filter((item) => item.include && item.name.trim());

  /** Saves the person's fixes (receipts only). Returns how many were saved. */
  async function rememberFixes() {
    if (kind !== "receipt") return 0;
    const corrections = findCorrections(scannedItems, items, store);
    await saveCorrections(uid, corrections);
    return corrections.length;
  }

  async function handleSave() {
    setSaving(true);
    try {
      await rememberFixes();
      await addPantryItems(uid, chosen);
      toast(`Added ${chosen.length} ${chosen.length === 1 ? "item" : "items"} to your pantry`);
      navigate("/pantry");
    } catch (err) {
      setError(err.message || "Couldn't save. Please try again.");
      setSaving(false);
    }
  }

  /**
   * Owner only: keep the fixes but add nothing to the pantry. For teaching
   * the app with old receipts whose food is long gone.
   */
  async function handleSaveFixesOnly() {
    setSaving(true);
    try {
      const count = await rememberFixes();
      toast(count === 0 ? "No fixes to save. Change a name or category first." : `Saved ${count} ${count === 1 ? "fix" : "fixes"}. Nothing was added to your pantry.`);
      if (count > 0) startOver();
    } catch (err) {
      setError(err.message || "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  /** Back to the first step with no photos, ready for the next receipt. */
  function startOver() {
    photos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
    setPhotos([]);
    setError("");
    setStep("pick");
  }

  return (
    <div className="scan-page">
      <Link to="/pantry" className="back-link">
        ‹ Pantry
      </Link>
      <h1>{text.title}</h1>

      {step === "pick" && kind === "label" && (
        <div className="card scan-pick">
          <p>{text.intro}</p>
          {CAMERA_TIP && <p className="muted small">{CAMERA_TIP}</p>}
          <PhotoButtons onChange={handleLabelPhoto} large />
          {error && <p className="error-text">{error}</p>}
          <p className="muted small">You'll check everything before it's added.</p>
        </div>
      )}

      {step === "pick" && kind === "receipt" && (
        <div className="card scan-pick">
          <p>{text.intro}</p>
          {CAMERA_TIP && <p className="muted small">{CAMERA_TIP}</p>}

          {photos.length > 0 && (
            <ol className="receipt-photos">
              {photos.map((photo, index) => (
                <li key={photo.previewUrl} className="receipt-photo">
                  <img src={photo.previewUrl} alt={`Receipt section ${index + 1}`} />
                  <span className="receipt-photo__label">
                    {photos.length === 1 ? "Photo" : index === 0 ? "Top" : index === photos.length - 1 ? "Bottom" : `Part ${index + 1}`}
                  </span>
                  <button className="icon-button receipt-photo__remove" onClick={() => removeReceiptPhoto(index)} aria-label={`Remove photo ${index + 1}`}>
                    <Icon name="x" size={16} strokeWidth={2.5} />
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div className="action-bar">
            {photos.length < MAX_RECEIPT_PHOTOS && (
              <PhotoButtons
                onChange={handleAddReceiptPhotos}
                multiple
                large={photos.length === 0}
                takeLabel={photos.length === 0 ? "Take photo" : "Take next section"}
                chooseLabel={photos.length === 0 ? "Choose from photos" : "Choose next section"}
              />
            )}
            {photos.length > 0 && (
              <button className="button button--primary" onClick={() => readPhotos(photos.map((photo) => photo.file))}>
                Read receipt{photos.length > 1 ? ` (${photos.length} photos)` : ""}
              </button>
            )}
          </div>

          {error && <p className="error-text">{error}</p>}
          <p className="muted small">
            {photos.length === 0
              ? "You'll check everything before it's added."
              : `Up to ${MAX_RECEIPT_PHOTOS} photos per receipt, in order from top to bottom. Overlapping items are only counted once.`}
          </p>
        </div>
      )}

      {step === "reading" && (
        <div className="card scan-reading" role="status">
          <div className="spinner" aria-hidden="true" />
          <p>{text.reading}</p>
          <p className="muted small">This usually takes 10–30 seconds.</p>
        </div>
      )}

      {step === "review" && (
        <>
          <div className="notice">
            {kind === "receipt" ? (
              <>
                Found <strong>{items.length}</strong> {items.length === 1 ? "item" : "items"}
                {store ? ` from ${store}` : ""}. Check them over. Untick anything you don't want added
                {items.some((item) => !item.isFood) ? " (non-food items start unticked)" : ""}.
              </>
            ) : (
              <>Check the details, then add it to your pantry.</>
            )}
          </div>

          <ul className="review-list">
            {items.map((item, index) => (
              <li key={index} className={`review-item ${item.include ? "" : "review-item--skipped"}`}>
                <label className="review-item__toggle">
                  <input
                    type="checkbox"
                    checked={item.include}
                    onChange={(event) => updateItem(index, { ...item, include: event.target.checked })}
                  />
                  <span>{item.include ? "Add" : "Skip"}</span>
                </label>
                <div className="review-item__main">
                  {item.receiptText && (
                    <p className="review-item__receipt">
                      Receipt: <code>{item.receiptText}</code>
                      {item.fromKnownList && <span className="review-item__known">Remembered</span>}
                    </p>
                  )}
                  <PantryItemFields
                    value={item}
                    onChange={(newValue) => updateItem(index, newValue)}
                    startWithDetailsOpen={kind === "label"}
                  />
                </div>
              </li>
            ))}
          </ul>

          {kind === "receipt" && (
            <button className="button button--small" onClick={addMissedItem}>
              + Add an item it missed
            </button>
          )}

          {error && <p className="error-text">{error}</p>}

          <div className="sticky-actions">
            <button className="button" onClick={startOver}>
              Scan again
            </button>
            {kind === "receipt" && user?.isOwner && (
              <button className="button" onClick={handleSaveFixesOnly} disabled={saving}>
                Save fixes only
              </button>
            )}
            <button className="button button--primary" onClick={handleSave} disabled={saving || chosen.length === 0}>
              {saving ? "Saving…" : `Add ${chosen.length} to pantry`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Photo buttons for scanning.
 *
 * "Take photo" uses capture="environment", which tells the phone to open the
 * back camera straight away. "Choose from photos" leaves capture off, so the
 * phone opens the photo library instead. (One button can't reliably do both:
 * newer iPhones skip the "Take Photo" option unless capture is set.)
 *
 * The hosted copy on claude.ai can't use the camera, so it only shows "Choose a photo".
 */
function PhotoButtons({ onChange, multiple = false, large = false, takeLabel = "Take photo", chooseLabel = "Choose from photos" }) {
  const size = large ? 22 : 18;
  const sizeClass = large ? "button--large" : "";

  if (!backend.features.camera) {
    return (
      <label className={`button button--primary file-button ${sizeClass}`}>
        <Icon name="photo" size={size} /> Choose a photo
        <input type="file" accept="image/*" multiple={multiple} onChange={onChange} />
      </label>
    );
  }

  return (
    <div className="photo-buttons">
      <label className={`button button--primary file-button ${sizeClass}`}>
        <Icon name="camera" size={size} /> {takeLabel}
        <input type="file" accept="image/*" capture="environment" onChange={onChange} />
      </label>
      {/* "multiple" lets people pick several receipt sections from the library at once. */}
      <label className="button file-button">
        <Icon name="photo" size={18} /> {chooseLabel}
        <input type="file" accept="image/*" multiple={multiple} onChange={onChange} />
      </label>
    </div>
  );
}
