// ------------------------------------------------------------------
// Recipe matching: compares a recipe's ingredients against what's in the
// pantry (and the "always have" staples) to decide what's missing.
// ------------------------------------------------------------------
import { normalizeName } from "./text.js";

/**
 * Words that turn one food into a DIFFERENT food when added to its name.
 *
 * "boneless skinless chicken breast" is still chicken breast, but
 * "peanut butter" is not butter and "garlic powder" is not garlic.
 * If the extra words include any of these, the two names don't match.
 *
 * Add words here if testing turns up more false matches.
 */
export const FOOD_CHANGING_WORDS = new Set([
  // "___ butter", "___ milk", "___ flour" made from something else
  "peanut", "almond", "cashew", "coconut", "oat", "soy", "rice", "apple", "cocoa",
  // different dairy products
  "ice", "sour", "cream", "condensed", "evaporated",
  // made FROM the food, not the food itself
  "broth", "stock", "bouillon", "powder", "paste", "sauce", "extract", "oil", "butter",
  "milk", "flour", "vinegar", "seasoning", "flake", "syrup", "soup", "chip", "jam", "jelly",
]);

/**
 * Checks whether two ingredient keys refer to the same food.
 *
 * They match if they're identical, or if one contains the other as whole
 * words AND none of the extra words is a food-changing word (see above).
 *
 *   "chicken breast" vs "boneless skinless chicken breast" -> match
 *   "salt" vs "unsalted butter"                            -> no ("salt" isn't a whole word there)
 *   "butter" vs "peanut butter"                            -> no ("peanut" changes the food)
 *   "garlic" vs "garlic powder"                            -> no ("powder" changes the food)
 */
export function ingredientKeysMatch(keyA, keyB) {
  if (!keyA || !keyB) return false;
  if (keyA === keyB) return true;

  const [shorter, longer] = keyA.length <= keyB.length ? [keyA, keyB] : [keyB, keyA];

  // Spaces around both make sure we only match whole words.
  if (!` ${longer} `.includes(` ${shorter} `)) return false;

  // Look at the words the longer name adds.
  const shorterWords = new Set(shorter.split(" "));
  const extraWords = longer.split(" ").filter((word) => !shorterWords.has(word));
  return !extraWords.some((word) => FOOD_CHANGING_WORDS.has(word));
}

/**
 * Finds the pantry group that best matches an ingredient.
 * Prefers an exact match; otherwise picks the longest (most specific) match.
 */
export function findPantryGroup(ingredientKey, pantryGroups) {
  const exact = pantryGroups.find((group) => group.key === ingredientKey);
  if (exact) return exact;

  const candidates = pantryGroups.filter((group) => ingredientKeysMatch(group.key, ingredientKey));
  if (candidates.length === 0) return null;

  return candidates.sort((a, b) => b.key.length - a.key.length)[0];
}

/** True if the ingredient is on the user's "always have" list. */
export function isStaple(ingredientKey, stapleKeys) {
  return stapleKeys.some((stapleKey) => ingredientKeysMatch(stapleKey, ingredientKey));
}

/**
 * Checks one recipe against the pantry.
 *
 * Returns:
 * {
 *   status: "ready" | "missing" | "unreadable",
 *   details: [{ ingredient, key, state: "have" | "staple" | "missing", group }],
 *   missing: [ ...ingredients the user doesn't have ],
 *   haveCount, total
 * }
 */
export function matchRecipe(recipe, pantryGroups, stapleKeys) {
  if (!recipe.readable || recipe.ingredients.length === 0) {
    return { status: "unreadable", details: [], missing: [], haveCount: 0, total: 0 };
  }

  const details = recipe.ingredients.map((ingredient) => {
    const key = normalizeName(ingredient.name);

    if (isStaple(key, stapleKeys)) {
      return { ingredient, key, state: "staple", group: null };
    }

    const group = findPantryGroup(key, pantryGroups);
    return { ingredient, key, state: group ? "have" : "missing", group };
  });

  const missing = details.filter((d) => d.state === "missing").map((d) => d.ingredient);

  return {
    status: missing.length === 0 ? "ready" : "missing",
    details,
    missing,
    haveCount: details.length - missing.length,
    total: details.length,
  };
}

/**
 * Sorts recipes for the "What can I make?" list:
 *   1. Ready to cook
 *   2. Fewest missing ingredients
 *   3. Recipes we couldn't read (always last)
 * Ties are sorted by title.
 */
export function sortByMatch(recipes) {
  const rank = (recipe) => {
    if (recipe.match.status === "ready") return 0;
    if (recipe.match.status === "missing") return recipe.match.missing.length;
    return 9999; // unreadable
  };

  return [...recipes].sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}
