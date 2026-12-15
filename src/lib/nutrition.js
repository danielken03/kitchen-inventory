// ------------------------------------------------------------------
// The nutrition facts the app keeps for each product, in ONE list.
// The add-item form, the package details, label scanning and barcode
// lookup all use this list, so adding a field here adds it everywhere.
// ------------------------------------------------------------------

export const NUTRITION_FIELDS = [
  { key: "servingSize", label: "Serving size", unit: "", isText: true },
  { key: "calories", label: "Calories", unit: "" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "sugar", label: "Sugar", unit: "g" },
  { key: "fiber", label: "Fiber", unit: "g" },
  { key: "sodium", label: "Sodium", unit: "mg" },
];

/** An empty nutrition object for forms: { servingSize: "", calories: "", ... } */
export function emptyNutrition() {
  return Object.fromEntries(NUTRITION_FIELDS.map((field) => [field.key, ""]));
}

/**
 * Keeps only the facts that were actually filled in.
 * Numbers are saved as numbers, serving size as text.
 *   { calories: "120", fat: "", servingSize: "4 oz" } -> { calories: 120, servingSize: "4 oz" }
 */
export function cleanNutrition(nutrition = {}) {
  const cleaned = {};
  for (const field of NUTRITION_FIELDS) {
    const value = nutrition?.[field.key];
    if (value === "" || value == null) continue;

    if (field.isText) {
      cleaned[field.key] = String(value).trim();
    } else {
      const number = Number(value);
      if (!Number.isNaN(number)) cleaned[field.key] = Math.round(number * 10) / 10;
    }
  }
  return cleaned;
}

/** Turns saved nutrition back into form values (numbers become text). */
export function nutritionToForm(nutrition = {}) {
  const form = emptyNutrition();
  for (const field of NUTRITION_FIELDS) {
    if (nutrition?.[field.key] != null) form[field.key] = String(nutrition[field.key]);
  }
  return form;
}
