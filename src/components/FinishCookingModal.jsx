// ------------------------------------------------------------------
// The "Finished cooking" checklist.
//
// For each recipe ingredient that's in the pantry, the user picks:
//   "Used some" (with an amount, pre-filled from the recipe when possible)
//   "Used it all"
//   "Didn't use"
// Then "Update pantry" subtracts it all in one go.
//
// Staples ("always have") and ingredients that weren't in the pantry are
// listed for reference but nothing is subtracted for them.
// ------------------------------------------------------------------
import { useState } from "react";
import Modal from "./Modal";
import { useData } from "../context/DataContext";
import { applyCookingChanges } from "../services/pantryService";
import { convertQuantity, formatNumber } from "../lib/units.js";
import { capitalize } from "../lib/text.js";
import Icon from "./Icon";

/**
 * Works out a starting amount for "Used some".
 * Example: recipe says 8 oz, pantry is measured in lb  ->  0.5
 */
function suggestedAmount(ingredient, pantryUnit) {
  if (ingredient.quantity == null) return "";
  const converted = convertQuantity(ingredient.quantity, ingredient.unit, pantryUnit);
  return converted == null ? "" : formatNumber(converted);
}

export default function FinishCookingModal({ recipe, onClose }) {
  const { uid } = useData();
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  // Only ingredients we found in the pantry can be subtracted.
  const pantryRows = recipe.match.details.filter((detail) => detail.state === "have");
  const otherRows = recipe.match.details.filter((detail) => detail.state !== "have");

  // One choice per pantry row, remembered by its position in the list.
  const [choices, setChoices] = useState(() =>
    pantryRows.map((detail) => {
      const unit = detail.group.totals[0]?.unit || "count"; // the unit the pantry uses
      return { action: "some", amount: suggestedAmount(detail.ingredient, unit), unit };
    })
  );

  function updateChoice(index, changes) {
    setChoices((current) => current.map((choice, i) => (i === index ? { ...choice, ...changes } : choice)));
  }

  async function handleConfirm() {
    setSaving(true);
    try {
      const changes = pantryRows.map((detail, index) => ({ group: detail.group, ...choices[index] }));
      await applyCookingChanges(uid, changes);
      setDone(true);
    } catch (error) {
      console.error(error);
      setError(error.message || "Couldn't update the pantry. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <Modal title="Enjoy your meal!" onClose={onClose}>
        <div className="empty-state">
          <div className="empty-state__icon"><Icon name="utensils" size={40} /></div>
          <p>Your pantry has been updated.</p>
          <button className="button button--primary" onClick={onClose}>
            Close
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="What did you use?"
      onClose={onClose}
      footer={
        <>
          <button className="button" onClick={onClose}>
            Cancel
          </button>
          <button className="button button--primary" onClick={handleConfirm} disabled={saving}>
            {saving ? "Updating…" : "Update pantry"}
          </button>
        </>
      }
    >
      <p className="muted">Check these over, then we'll take them out of your pantry.</p>
      {error && <p className="error-text">{error}</p>}

      {pantryRows.length === 0 && <p>None of this recipe's ingredients are tracked in your pantry.</p>}

      <ul className="finish-list">
        {pantryRows.map((detail, index) => {
          const choice = choices[index];
          return (
            <li key={index} className="finish-row">
              <div className="finish-row__title">
                <strong>{detail.group.name}</strong>
                <span className="muted small">
                  Recipe: {detail.ingredient.original || detail.ingredient.name} · You have {detail.group.totalText}
                </span>
              </div>

              <div className="segmented">
                {[
                  ["some", "Used some"],
                  ["all", "Used it all"],
                  ["none", "Didn't use"],
                ].map(([action, label]) => (
                  <button
                    key={action}
                    type="button"
                    className={choice.action === action ? "segmented__option--active" : ""}
                    onClick={() => updateChoice(index, { action })}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {choice.action === "some" && (
                <div className="inline-edit">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    placeholder="How much?"
                    value={choice.amount}
                    onChange={(event) => updateChoice(index, { amount: event.target.value })}
                    aria-label={`Amount of ${detail.group.name} used`}
                  />
                  <span>{choice.unit === "count" ? "" : choice.unit}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {otherRows.length > 0 && (
        <div className="finish-other">
          <h3>Not subtracted</h3>
          <ul>
            {otherRows.map((detail, index) => (
              <li key={index}>
                {capitalize(detail.ingredient.name)}{" "}
                <span className="muted small">
                  {detail.state === "staple" ? "(always have)" : "(wasn't in your pantry)"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
