// ------------------------------------------------------------------
// Cleans up what the AI sends back.
//
// AI answers are usually right, but never guaranteed: a number might
// arrive as text ("2"), a unit might be one we don't use ("dozen"), a
// category might be misspelled. These functions make sure every value
// fits what the rest of the app expects before anything is saved.
// ------------------------------------------------------------------
import { CATEGORIES, guessCategory } from "./categories.js";
import { UNIT_OPTIONS, lookupUnit } from "./units.js";
import { capitalize } from "./text.js";
import { emptyNutrition, nutritionToForm } from "./nutrition.js";

const KNOWN_UNITS = UNIT_OPTIONS.map((option) => option.value);

/** Returns a unit we know, or `fallback`. "lbs" -> "lb", "dozen" -> fallback */
function cleanUnit(unit, fallback) {
  if (!unit) return fallback;
  if (KNOWN_UNITS.includes(unit)) return unit;
  return lookupUnit(String(unit)) || fallback;
}

function cleanNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
}

/**
 * One scanned grocery item, ready for the review screen.
 * Values are kept as text where the review form edits them.
 */
export function cleanScannedItem(raw = {}) {
  const name = capitalize(String(raw.name || raw.productName || "").trim());
  let quantity = cleanNumber(raw.quantity, 1);
  let unit = cleanUnit(raw.unit, "count");

  // "1 dozen" eggs -> 12 count
  if (String(raw.unit).toLowerCase() === "dozen") {
    quantity *= 12;
    unit = "count";
  }

  return {
    include: raw.isFood !== false && Boolean(name), // non-food starts unchecked
    isFood: raw.isFood !== false,
    receiptText: String(raw.receiptText || "").trim(), // the line as printed, for remembering fixes
    name,
    productName: String(raw.productName || "").trim(),
    brand: String(raw.brand || "").trim(),
    quantity: String(Math.round(quantity * 100) / 100),
    unit,
    category: CATEGORIES.includes(raw.category) ? raw.category : guessCategory(name),
    nutrition: raw.nutrition ? nutritionToForm(raw.nutrition) : emptyNutrition(),
  };
}

/** The receipt answer: { items: [...] } -> a clean list. */
export function cleanReceiptResult(result) {
  const items = Array.isArray(result?.items) ? result.items : [];
  return items.map(cleanScannedItem).filter((item) => item.name);
}

/** The label answer: { item: {...} } -> one clean item, or null. */
export function cleanLabelResult(result) {
  const item = cleanScannedItem(result?.item || result || {});
  return item.name ? item : null;
}

/** The recipe-text answer -> values for the recipe form. */
export function cleanRecipeResult(result) {
  const recipe = result?.recipe || result || {};
  const ingredients = (Array.isArray(recipe.ingredients) ? recipe.ingredients : [])
    .map((ingredient) => ({
      quantity: ingredient.quantity == null || ingredient.quantity === "" ? "" : String(cleanNumber(ingredient.quantity, "")),
      unit: ingredient.unit ? cleanUnit(ingredient.unit, "") : "",
      name: String(ingredient.name || "").trim(),
    }))
    .filter((ingredient) => ingredient.name);

  return {
    title: String(recipe.title || "").trim(),
    servings: String(recipe.servings || "").trim(),
    ingredients,
    instructions: String(recipe.instructions || "").trim(),
    notes: String(recipe.notes || "").trim(),
  };
}
