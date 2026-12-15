// ------------------------------------------------------------------
// Reads one line of recipe text and splits it into parts.
//
//   "2 1/2 cups all-purpose flour, sifted"
//     -> { quantity: 2.5, unit: "cup", name: "all-purpose flour" }
//
//   "1 (14 oz) can diced tomatoes"
//     -> { quantity: 1, unit: "can", name: "tomatoes" }
//
// This is used for Pinterest recipes (which arrive as plain text lines)
// and for the "paste a list" shortcut on the add-recipe form.
// ------------------------------------------------------------------
import { lookupUnit } from "./units.js";

// Special fraction characters some blogs use, and their plain-text version.
const UNICODE_FRACTIONS = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅛": "1/8",
};

// Words that describe HOW to prepare something, not WHAT it is.
// We remove them so "2 cloves garlic, minced" matches "garlic" in the pantry.
const PREP_WORDS = [
  "fresh",
  "freshly",
  "large",
  "small",
  "medium",
  "chopped",
  "diced",
  "minced",
  "sliced",
  "finely",
  "roughly",
  "thinly",
  "divided",
  "softened",
  "melted",
  "packed",
  "heaping",
  "level",
  "about",
  "approximately",
  "optional",
];

/** Turns text like "1 1/2", "3/4" or "2.5" into a number. */
function parseNumber(text) {
  const parts = text.trim().split(/\s+/); // "1 1/2" -> ["1", "1/2"]
  let total = 0;

  for (const part of parts) {
    if (part.includes("/")) {
      const [top, bottom] = part.split("/").map(Number);
      if (bottom) total += top / bottom;
    } else {
      total += Number(part);
    }
  }

  return Number.isNaN(total) ? null : total;
}

/**
 * Splits one ingredient line into { original, quantity, unit, name }.
 * quantity is null and unit is "" when the line doesn't have them.
 */
export function parseIngredientLine(line) {
  const original = String(line || "").trim();
  let rest = original;

  // 1. Swap special fraction characters for normal ones: "1½" -> "1 1/2"
  for (const [symbol, plain] of Object.entries(UNICODE_FRACTIONS)) {
    rest = rest.split(symbol).join(` ${plain}`);
  }

  // 2. Remove anything in parentheses: "1 (14 oz) can" -> "1 can"
  rest = rest.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();

  // 3. Read the number at the start, if there is one.
  let quantity = null;
  const numberMatch = rest.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+)/);
  if (numberMatch) {
    quantity = parseNumber(numberMatch[0]);
    rest = rest.slice(numberMatch[0].length).trim();

    // Skip the second half of a range like "2-3" or "2 to 3".
    rest = rest.replace(/^(-|–|to)\s*[\d./]+\s*/, "").trim();
  }

  // 4. Read the unit, if the next word (or two words, like "fl oz") is one.
  let unit = "";
  const words = rest.split(" ");
  const twoWordUnit = lookupUnit(`${words[0]} ${words[1] || ""}`.trim());
  const oneWordUnit = lookupUnit(words[0]);

  if (words.length > 2 && twoWordUnit && words[1]) {
    unit = twoWordUnit;
    rest = words.slice(2).join(" ");
  } else if (words.length > 1 && oneWordUnit) {
    unit = oneWordUnit;
    rest = words.slice(1).join(" ");
  }

  // 5. Clean up what's left to get just the ingredient name.
  let name = rest
    .replace(/^of\s+/i, "") // "2 cups of milk" -> "milk"
    .split(",")[0] // "garlic, minced" -> "garlic"
    .replace(/\bto taste\b/gi, "")
    .replace(/\bfor serving\b/gi, "");

  const keptWords = name
    .split(/\s+/)
    .filter((word) => word && !PREP_WORDS.includes(word.toLowerCase()));
  name = keptWords.join(" ").trim();

  // If cleaning removed everything, fall back to the original text.
  if (!name) name = original;

  return { original, quantity, unit, name };
}

/** Parses many lines at once, skipping blank ones. */
export function parseIngredientLines(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map(parseIngredientLine);
}
