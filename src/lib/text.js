// ------------------------------------------------------------------
// Small text helpers used all over the app.
//
// The most important one is normalizeName(). It turns any food name into
// a simple "key" so that "Eggs", "egg" and "EGGS!" are all treated as the
// same ingredient. Both the pantry and the recipes use this, which is what
// makes recipe matching work.
// ------------------------------------------------------------------

/**
 * Turns a plural word into its singular form, using simple English rules.
 * It's not perfect, but it's consistent: the pantry and recipes both run
 * through it, so they always end up with the same result.
 *
 *   "cherries" -> "cherry"   "tomatoes" -> "tomato"
 *   "peaches"  -> "peach"    "eggs"     -> "egg"
 */
export function singularize(word) {
  if (word.length <= 3) return word; // short words like "gas" or "oz" stay as-is

  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.endsWith("oes")) return word.slice(0, -2);
  if (/(ches|shes|sses|xes|zes)$/.test(word)) return word.slice(0, -2);

  // Words ending in "ss", "us" or "is" are usually not plurals (glass, hummus, ...)
  if (word.endsWith("s") && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);

  return word;
}

/**
 * Makes a matching "key" from a food name.
 *   "Chicken Breasts"  -> "chicken breast"
 *   "  Green-Onions! " -> "green onion"
 */
export function normalizeName(name) {
  if (!name) return "";

  return String(name)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ") // turn punctuation (including dashes) into spaces
    .split(/\s+/) // split into words
    .filter(Boolean) // drop empty strings
    .map(singularize)
    .join(" ");
}

/** "chicken breast" -> "Chicken breast" (just the first letter capitalized) */
export function capitalize(text) {
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Dates are saved as plain numbers: milliseconds since 1970 (what
 * Date.now() gives). This turns one into a short date like "Oct 25".
 */
export function formatShortDate(value) {
  const millis = timestampToMillis(value);
  if (!millis) return "just now";
  return new Date(millis).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Turns a saved date into milliseconds for sorting.
 * Accepts a number (how this app saves dates) or a Firestore Timestamp
 * object (in case any older data was saved that way).
 */
export function timestampToMillis(value) {
  if (typeof value === "number") return value;
  if (value?.toMillis) return value.toMillis();
  return 0;
}
