// ------------------------------------------------------------------
// Opens when you tap an item on the Pantry page (e.g. "Chicken breast").
//
// Shows every package of it with product details and nutrition, and lets
// you change the amount left, remove a package, rename the item, or
// change its category.
// ------------------------------------------------------------------
import { useState } from "react";
import Modal from "./Modal";
import { useData } from "../context/DataContext";
import { useConfirm, useToast } from "../context/FeedbackContext";
import {
  editPantryGroup,
  removePantryGroup,
  removePantryItem,
  updatePantryQuantity,
} from "../services/pantryService";
import { formatQuantity } from "../lib/units.js";
import { formatShortDate } from "../lib/text.js";
import { CATEGORIES } from "../lib/categories.js";
import { NUTRITION_FIELDS } from "../lib/nutrition.js";

export default function PantryGroupModal({ group, onClose }) {
  const { uid } = useData();
  const confirm = useConfirm();
  const toast = useToast();
  const [editing, setEditing] = useState(false);

  async function handleRemoveAll() {
    const ok = await confirm({
      title: `Remove all ${group.name.toLowerCase()}?`,
      message: `This removes ${group.packages.length === 1 ? "it" : `all ${group.packages.length} packages`} from your pantry.`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    await removePantryGroup(uid, group);
    toast(`Removed ${group.name.toLowerCase()}`);
    onClose();
  }

  return (
    <Modal
      title={group.name}
      onClose={onClose}
      footer={
        <>
          <button className="button" onClick={() => setEditing(!editing)}>
            {editing ? "Cancel edit" : "Rename / category"}
          </button>
          <button className="button button--danger-outline" onClick={handleRemoveAll}>
            Remove all
          </button>
        </>
      }
    >
      <p className="muted">
        {group.totalText} total · {group.packages.length} {group.packages.length === 1 ? "package" : "packages"} ·{" "}
        {group.category}
      </p>

      {editing && <GroupEditor uid={uid} group={group} onDone={() => setEditing(false)} />}

      <div className="package-list">
        {group.packages.map((pkg) => (
          <PackageCard key={pkg.id} uid={uid} pkg={pkg} />
        ))}
      </div>
    </Modal>
  );
}

/** Rename the item and/or change its category (applies to every package). */
function GroupEditor({ uid, group, onDone }) {
  const [name, setName] = useState(group.name);
  const [category, setCategory] = useState(group.category);
  const [saving, setSaving] = useState(false);

  async function handleSave(event) {
    event.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    await editPantryGroup(uid, group, { name, category });
    setSaving(false);
    onDone();
  }

  return (
    <form className="details-box" onSubmit={handleSave}>
      <div className="field-row">
        <label className="field" htmlFor="group-name">
          <span>Name</span>
          <input id="group-name" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field" htmlFor="group-category">
          <span>Category</span>
          <select id="group-category" value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted small">Tip: rename to the same name as another item to combine them.</p>
      <div>
        <button className="button button--primary button--small" type="submit" disabled={saving || !name.trim()}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}

/** One package inside the modal. */
function PackageCard({ uid, pkg }) {
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(String(pkg.quantity));

  const nutrition = pkg.nutrition || {};
  const filledFacts = NUTRITION_FIELDS.filter((field) => nutrition[field.key] != null && nutrition[field.key] !== "");

  async function saveAmount() {
    await updatePantryQuantity(uid, pkg.id, amount);
    setEditing(false);
  }

  return (
    <div className="package-card">
      <div className="package-card__amount">{formatQuantity(pkg.quantity, pkg.unit)}</div>
      {pkg.productName && <div className="package-card__product">{pkg.productName}</div>}
      {pkg.brand && !pkg.productName?.includes(pkg.brand) && <div className="muted">{pkg.brand}</div>}
      <div className="muted small">
        Added {formatShortDate(pkg.addedAt)}
        {pkg.barcode && ` · Barcode ${pkg.barcode}`}
        {pkg.sample && " · Example data"}
      </div>

      {filledFacts.length > 0 && (
        <dl className="nutrition">
          {filledFacts.map((field) => (
            <div key={field.key} className="nutrition__row">
              <dt>{field.label}</dt>
              <dd>
                {nutrition[field.key]}
                {field.unit && ` ${field.unit}`}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {editing ? (
        <div className="inline-edit">
          <input
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-label="Amount left"
          />
          <span>{pkg.unit === "count" ? "left" : `${pkg.unit} left`}</span>
          <button className="button button--primary button--small" onClick={saveAmount}>
            Save
          </button>
          <button className="button button--small" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="package-card__actions">
          <button className="button button--small" onClick={() => setEditing(true)}>
            Used some
          </button>
          <button className="button button--small" onClick={() => removePantryItem(uid, pkg.id)}>
            Used it all / threw out
          </button>
        </div>
      )}
    </div>
  );
}
