// ------------------------------------------------------------------
// Everything that CHANGES the pantry. (Reading is done by DataContext.)
//
// The pantry is a list of PACKAGES. Buying chicken breast twice makes two
// entries with the same name; the Pantry page shows them as one line.
// ------------------------------------------------------------------
import backend from "@backend";
import { normalizeName, capitalize } from "../lib/text.js";
import { guessCategory } from "../lib/categories.js";
import { convertQuantity } from "../lib/units.js";
import { cleanNutrition } from "../lib/nutrition.js";

/**
 * Builds the saved record for one package of food from form values.
 * Used by: typing an item in, scanning, barcode lookup, the shopping list.
 */
export function buildPantryRecord(item) {
  const name = capitalize(String(item.name).trim());
  return {
    name, // generic name shown in the list, e.g. "Chicken breast"
    ingredientKey: normalizeName(name), // matching key, e.g. "chicken breast"
    quantity: Number(item.quantity) || 1,
    unit: item.unit || "count",
    category: item.category || guessCategory(name),
    productName: item.productName?.trim() || "", // e.g. "Great Value Boneless Chicken Breast"
    brand: item.brand?.trim() || "",
    barcode: item.barcode?.trim() || "",
    nutrition: cleanNutrition(item.nutrition),
    addedAt: Date.now(),
    ...(item.sample ? { sample: true } : {}), // marks example data (Settings can remove it)
  };
}

/** Adds one package. */
export async function addPantryItem(uid, item) {
  await backend.add(uid, "pantry", buildPantryRecord(item));
}

/** Adds many packages at once (after scanning a receipt). */
export async function addPantryItems(uid, items) {
  await backend.writeMany(
    uid,
    items.map((item) => ({ op: "set", collection: "pantry", data: buildPantryRecord(item) }))
  );
}

/** Changes how much is left in one package. Removes it if the amount is 0. */
export async function updatePantryQuantity(uid, itemId, quantity) {
  const amount = Number(quantity);
  if (!amount || amount <= 0) {
    await backend.remove(uid, "pantry", itemId);
  } else {
    await backend.update(uid, "pantry", itemId, { quantity: amount });
  }
}

/** Removes one package (used up or thrown out). */
export async function removePantryItem(uid, itemId) {
  await backend.remove(uid, "pantry", itemId);
}

/** Removes every package in a group (e.g. all the chicken breast). */
export async function removePantryGroup(uid, group) {
  await backend.writeMany(
    uid,
    group.packages.map((pkg) => ({ op: "delete", collection: "pantry", id: pkg.id }))
  );
}

/**
 * Renames a group and/or changes its category, for every package in it.
 * Renaming to a name you already have merges the two groups on screen.
 */
export async function editPantryGroup(uid, group, { name, category }) {
  const cleanName = capitalize(name.trim());
  await backend.writeMany(
    uid,
    group.packages.map((pkg) => ({
      op: "update",
      collection: "pantry",
      id: pkg.id,
      data: { name: cleanName, ingredientKey: normalizeName(cleanName), category },
    }))
  );
}

/**
 * Applies the "Finished cooking" checklist to the pantry.
 *
 * `changes` is a list like:
 *   [{ group, action: "all" }]                         -> remove every package
 *   [{ group, action: "some", amount: 1, unit: "lb" }] -> subtract 1 lb
 *   [{ group, action: "none" }]                        -> leave it alone
 *
 * When subtracting, it uses up the OLDEST package first, and removes any
 * package that reaches zero.
 */
export async function applyCookingChanges(uid, changes) {
  const operations = [];

  for (const change of changes) {
    if (change.action === "all") {
      for (const pkg of change.group.packages) {
        operations.push({ op: "delete", collection: "pantry", id: pkg.id });
      }
      continue;
    }
    if (change.action !== "some") continue;

    let amountLeftToRemove = Number(change.amount) || 0; // measured in change.unit

    for (const pkg of change.group.packages) {
      if (amountLeftToRemove <= 0) break;

      // How much is in this package, in the same unit as the change?
      const available = convertQuantity(pkg.quantity, pkg.unit, change.unit);
      if (available == null) continue; // units don't convert (e.g. cups vs lb): skip this package

      if (available <= amountLeftToRemove + 0.0001) {
        // This package gets used up completely.
        operations.push({ op: "delete", collection: "pantry", id: pkg.id });
        amountLeftToRemove -= available;
      } else {
        // Part of it is used. Save what's left, in the package's own unit.
        const remaining = convertQuantity(available - amountLeftToRemove, change.unit, pkg.unit);
        operations.push({
          op: "update",
          collection: "pantry",
          id: pkg.id,
          data: { quantity: Math.round(remaining * 100) / 100 },
        });
        amountLeftToRemove = 0;
      }
    }
  }

  await backend.writeMany(uid, operations);
}
