// ------------------------------------------------------------------
// Units of measurement: the list shown in dropdowns, how to recognize
// them in recipe text ("tablespoons" -> "tbsp"), and how to convert
// between them (cups <-> tablespoons, pounds <-> ounces, etc.).
// ------------------------------------------------------------------

/** The choices shown in every "unit" dropdown in the app. */
export const UNIT_OPTIONS = [
  { value: "count", label: "count (each)" },
  { value: "lb", label: "lb" },
  { value: "oz", label: "oz" },
  { value: "g", label: "g" },
  { value: "kg", label: "kg" },
  { value: "cup", label: "cup" },
  { value: "tbsp", label: "tbsp" },
  { value: "tsp", label: "tsp" },
  { value: "fl oz", label: "fl oz" },
  { value: "ml", label: "ml" },
  { value: "l", label: "liter" },
  { value: "pt", label: "pint" },
  { value: "qt", label: "quart" },
  { value: "gal", label: "gallon" },
  { value: "can", label: "can" },
  { value: "jar", label: "jar" },
  { value: "bottle", label: "bottle" },
  { value: "bag", label: "bag" },
  { value: "box", label: "box" },
  { value: "package", label: "package" },
  { value: "bunch", label: "bunch" },
  { value: "clove", label: "clove" },
  { value: "slice", label: "slice" },
  { value: "stick", label: "stick" },
  { value: "pinch", label: "pinch" },
];

// Settings → Preferences → Units trims the dropdowns to one system.
const US_ONLY = new Set(["lb", "oz", "cup", "fl oz", "pt", "qt", "gal"]);
const METRIC_ONLY = new Set(["g", "kg", "ml", "l"]);

/**
 * The dropdown choices for a units preference ("all", "us" or "metric").
 * keepValue stays in the list even if it's from the other system, so an
 * item saved in grams still shows "g" for someone on US units.
 */
export function unitOptionsFor(system = "all", keepValue = "") {
  if (system !== "us" && system !== "metric") return UNIT_OPTIONS;
  const hide = system === "us" ? METRIC_ONLY : US_ONLY;
  return UNIT_OPTIONS.filter((option) => !hide.has(option.value) || option.value === keepValue);
}

/**
 * Every way a unit might be written in a recipe, mapped to our standard name.
 * Used by the ingredient parser when it reads lines like "2 Tbsp. butter".
 */
const UNIT_ALIASES = {
  count: ["each", "whole", "piece", "pieces"],
  lb: ["lb", "lbs", "pound", "pounds"],
  oz: ["oz", "ounce", "ounces"],
  g: ["g", "gram", "grams"],
  kg: ["kg", "kilogram", "kilograms"],
  cup: ["cup", "cups", "c"],
  tbsp: ["tbsp", "tbs", "tbl", "tablespoon", "tablespoons", "T"],
  tsp: ["tsp", "teaspoon", "teaspoons", "t"],
  "fl oz": ["fl oz", "fluid ounce", "fluid ounces"],
  ml: ["ml", "milliliter", "milliliters", "millilitre", "millilitres"],
  l: ["l", "liter", "liters", "litre", "litres"],
  pt: ["pt", "pint", "pints"],
  qt: ["qt", "quart", "quarts"],
  gal: ["gal", "gallon", "gallons"],
  can: ["can", "cans"],
  jar: ["jar", "jars"],
  bottle: ["bottle", "bottles"],
  bag: ["bag", "bags"],
  box: ["box", "boxes"],
  package: ["package", "packages", "pkg", "packet", "packets"],
  bunch: ["bunch", "bunches"],
  clove: ["clove", "cloves"],
  slice: ["slice", "slices"],
  stick: ["stick", "sticks"],
  pinch: ["pinch", "pinches", "dash", "dashes"],
};

// Build a quick lookup table: "tablespoons" -> "tbsp", "lbs" -> "lb", ...
// (Most aliases are stored lowercase. "T" and "t" are case-sensitive on
//  purpose, because in recipes a capital T means tablespoon.)
const ALIAS_LOOKUP = {};
for (const [unit, aliases] of Object.entries(UNIT_ALIASES)) {
  for (const alias of aliases) {
    ALIAS_LOOKUP[alias] = unit;
  }
}

/**
 * Looks up a word (or two words, like "fl oz") and returns our standard
 * unit name, or null if it isn't a unit.
 */
export function lookupUnit(word) {
  if (!word) return null;
  const cleaned = word.replace(/\.$/, ""); // "Tbsp." -> "Tbsp"
  if (cleaned === "T" || cleaned === "t") return ALIAS_LOOKUP[cleaned];
  return ALIAS_LOOKUP[cleaned.toLowerCase()] || null;
}

// How big each unit is compared to one "base" unit of its family.
const WEIGHT_IN_GRAMS = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592 };
// US kitchen measures are all exact fractions of a cup, so they are
// written that way (1 cup = 16 tbsp = 48 tsp) to keep conversions exact.
const CUP_IN_ML = 236.5882365;
const VOLUME_IN_ML = {
  ml: 1,
  l: 1000,
  tsp: CUP_IN_ML / 48,
  tbsp: CUP_IN_ML / 16,
  "fl oz": CUP_IN_ML / 8,
  cup: CUP_IN_ML,
  pt: CUP_IN_ML * 2,
  qt: CUP_IN_ML * 4,
  gal: CUP_IN_ML * 16,
};

/** A blank unit means "count" (for example "2 eggs"). */
function cleanUnit(unit) {
  return unit ? unit : "count";
}

/**
 * Converts a quantity from one unit to another.
 * Returns null when the two units can't be converted (like cups -> pounds).
 *
 *   convertQuantity(2, "cup", "tbsp")  -> 32
 *   convertQuantity(16, "oz", "lb")    -> 1
 *   convertQuantity(1, "cup", "lb")    -> null
 */
export function convertQuantity(quantity, fromUnit, toUnit) {
  const from = cleanUnit(fromUnit);
  const to = cleanUnit(toUnit);

  if (quantity == null || Number.isNaN(Number(quantity))) return null;
  if (from === to) return Number(quantity);

  if (from in WEIGHT_IN_GRAMS && to in WEIGHT_IN_GRAMS) {
    return (quantity * WEIGHT_IN_GRAMS[from]) / WEIGHT_IN_GRAMS[to];
  }
  if (from in VOLUME_IN_ML && to in VOLUME_IN_ML) {
    return (quantity * VOLUME_IN_ML[from]) / VOLUME_IN_ML[to];
  }
  return null;
}

/** Rounds a number for display: 1.3333 -> "1.33", 2.0 -> "2" */
export function formatNumber(value) {
  if (value == null) return "";
  return String(Math.round(Number(value) * 100) / 100);
}

/** Formats a quantity and unit for display: (2, "lb") -> "2 lb", (3, "count") -> "3" */
export function formatQuantity(quantity, unit) {
  const number = formatNumber(quantity);
  if (!unit || unit === "count") return number;
  return `${number} ${unit}`;
}

/**
 * Adds up a list of packages, combining units that can be converted.
 * Returns a list like [{ quantity: 3, unit: "lb" }, { quantity: 2, unit: "count" }].
 *
 * Example: 1 lb + 16 oz + 2 count  ->  [{2, "lb"}, {2, "count"}]
 */
export function totalByUnit(packages) {
  const totals = []; // each entry: { quantity, unit }

  for (const pkg of packages) {
    const unit = cleanUnit(pkg.unit);
    const quantity = Number(pkg.quantity) || 0;

    // Try to add this package into a total we already have.
    const existing = totals.find((total) => convertQuantity(1, unit, total.unit) != null);
    if (existing) {
      existing.quantity += convertQuantity(quantity, unit, existing.unit);
    } else {
      totals.push({ quantity, unit });
    }
  }

  return totals;
}

/** Turns totalByUnit() output into a readable string like "2 lb + 3". */
export function formatTotals(totals) {
  return totals.map((total) => formatQuantity(total.quantity, total.unit)).join(" + ");
}
