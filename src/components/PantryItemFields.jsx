// ------------------------------------------------------------------
// The form fields for one grocery item: name, amount, unit, category,
// plus optional product details and nutrition facts.
//
// Used in two places:
//   - the "Add to pantry" form (AddPantryItemModal)
//   - each row of the scan review screen (ScanPage)
//
// It's a "controlled" component: the parent keeps the values and passes
// them in as `value`; every change calls `onChange` with the new values.
// ------------------------------------------------------------------
import { useId, useState } from "react";
import UnitSelect from "./UnitSelect";
import { CATEGORIES, guessCategory } from "../lib/categories.js";
import { NUTRITION_FIELDS } from "../lib/nutrition.js";

export default function PantryItemFields({ value, onChange, autoFocus = false, startWithDetailsOpen = false }) {
  const id = useId(); // unique prefix so labels point at the right inputs
  const [showDetails, setShowDetails] = useState(startWithDetailsOpen);
  const [categoryTouched, setCategoryTouched] = useState(false);

  function update(field, fieldValue) {
    onChange({ ...value, [field]: fieldValue });
  }

  function updateNutrition(field, fieldValue) {
    onChange({ ...value, nutrition: { ...value.nutrition, [field]: fieldValue } });
  }

  function handleNameChange(name) {
    // Keep guessing the category from the name until the user picks one.
    onChange({ ...value, name, category: categoryTouched ? value.category : guessCategory(name) });
  }

  const hasDetails = value.productName || value.brand || Object.values(value.nutrition || {}).some(Boolean);

  return (
    <div className="item-fields">
      <label className="field" htmlFor={`${id}-name`}>
        <span>What is it?</span>
        <input
          id={`${id}-name`}
          autoFocus={autoFocus}
          required
          placeholder="e.g. Chicken breast"
          value={value.name}
          onChange={(event) => handleNameChange(event.target.value)}
        />
      </label>

      <div className="field-row field-row--three">
        <label className="field" htmlFor={`${id}-qty`}>
          <span>Amount</span>
          <input
            id={`${id}-qty`}
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={value.quantity}
            onChange={(event) => update("quantity", event.target.value)}
          />
        </label>
        <label className="field" htmlFor={`${id}-unit`}>
          <span>Unit</span>
          <UnitSelect id={`${id}-unit`} value={value.unit} onChange={(unit) => update("unit", unit)} />
        </label>
        <label className="field" htmlFor={`${id}-category`}>
          <span>Category</span>
          <select
            id={`${id}-category`}
            value={value.category}
            onChange={(event) => {
              setCategoryTouched(true);
              update("category", event.target.value);
            }}
          >
            {CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </label>
      </div>

      <button type="button" className="link-button" onClick={() => setShowDetails(!showDetails)} aria-expanded={showDetails}>
        {showDetails ? "▾ Hide" : "▸ Show"} product details & nutrition{hasDetails && !showDetails ? " (filled in)" : ""}
      </button>

      {showDetails && (
        <div className="details-box">
          <div className="field-row">
            <label className="field" htmlFor={`${id}-product`}>
              <span>Full product name</span>
              <input
                id={`${id}-product`}
                placeholder="e.g. Great Value Boneless Chicken Breast"
                value={value.productName}
                onChange={(event) => update("productName", event.target.value)}
              />
            </label>
            <label className="field field--medium" htmlFor={`${id}-brand`}>
              <span>Brand</span>
              <input id={`${id}-brand`} value={value.brand} onChange={(event) => update("brand", event.target.value)} />
            </label>
          </div>

          <div className="nutrition-grid">
            {NUTRITION_FIELDS.map((field) => (
              <label key={field.key} className="field" htmlFor={`${id}-${field.key}`}>
                <span>
                  {field.label}
                  {field.unit && ` (${field.unit})`}
                </span>
                <input
                  id={`${id}-${field.key}`}
                  type={field.isText ? "text" : "number"}
                  inputMode={field.isText ? "text" : "decimal"}
                  step="any"
                  placeholder={field.isText ? "e.g. 4 oz" : ""}
                  value={value.nutrition?.[field.key] ?? ""}
                  onChange={(event) => updateNutrition(field.key, event.target.value)}
                />
              </label>
            ))}
          </div>
          <p className="muted small">Nutrition facts are per serving, as printed on the label.</p>
        </div>
      )}
    </div>
  );
}
