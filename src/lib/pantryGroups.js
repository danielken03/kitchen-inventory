// ------------------------------------------------------------------
// Groups pantry packages by their generic name.
//
// In the database, every package is its own entry. If you buy chicken
// breast twice, there are two entries. On screen, we want ONE line that
// says "Chicken breast — 4 lb" and lets you tap in to see both packages.
// ------------------------------------------------------------------
import { capitalize, normalizeName, timestampToMillis } from "./text.js";
import { formatTotals, totalByUnit } from "./units.js";

/**
 * Turns a flat list of pantry packages into groups.
 *
 * Each group looks like:
 * {
 *   key: "chicken breast",          // matching key
 *   name: "Chicken breast",         // display name
 *   category: "Meat & Seafood",
 *   packages: [ ...pantry items, oldest first ],
 *   totals: [{ quantity: 4, unit: "lb" }],
 *   totalText: "4 lb",
 * }
 */
export function groupPantryItems(pantryItems) {
  const groupsByKey = new Map();

  for (const item of pantryItems) {
    const key = item.ingredientKey || normalizeName(item.name);
    if (!key) continue;

    if (!groupsByKey.has(key)) {
      groupsByKey.set(key, {
        key,
        name: capitalize(item.name),
        category: item.category || "Other",
        packages: [],
      });
    }
    groupsByKey.get(key).packages.push(item);
  }

  const groups = [...groupsByKey.values()];

  for (const group of groups) {
    // Oldest first, so cooking uses up older packages before newer ones.
    group.packages.sort((a, b) => timestampToMillis(a.addedAt) - timestampToMillis(b.addedAt));
    group.totals = totalByUnit(group.packages);
    group.totalText = formatTotals(group.totals);
  }

  return groups.sort((a, b) => a.name.localeCompare(b.name));
}
