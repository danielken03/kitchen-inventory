// ------------------------------------------------------------------
// After a receipt is scanned: take what you bought off the shopping list.
//
// It subtracts the AMOUNT bought, not the whole line:
//   list says 5 cans of green beans, receipt has 2 -> list now says 3
//   list says 2 avocados, receipt has 2            -> line removed
//
// How "amount bought" is worked out, in the list item's unit:
//   - both are simple counts (count, can, jar, bag, ...) -> the number bought
//   - both are weights or both volumes -> converted (16 oz bought off a 2 lb line = 1 lb)
//   - anything else (list says "1", receipt says 2.3 lb of chicken) -> counts as 1 bought
//
// Pure logic, no saving: planShoppingUpdates() returns the changes and
// the caller saves them. Tested in tests/logic.test.js.
// ------------------------------------------------------------------
import { normalizeName } from "./text.js";
import { ingredientKeysMatch } from "./matching.js";
import { convertQuantity } from "./units.js";

// Units that just mean "how many things".
const COUNT_UNITS = new Set(["", "count", "can", "jar", "bottle", "bag", "box", "package", "bunch", "stick", "slice"]);

function amountBoughtInListUnit(bought, listItem) {
  const boughtQty = Number(bought.quantity) || 1;
  const boughtUnit = bought.unit || "";
  const listUnit = listItem.unit || "";
  if (COUNT_UNITS.has(boughtUnit) && COUNT_UNITS.has(listUnit)) return boughtQty;
  const converted = convertQuantity(boughtQty, boughtUnit, listUnit);
  return converted == null ? 1 : converted;
}

/**
 * @param listItems   the shopping list
 * @param boughtItems the receipt items being added to the pantry ({ name, quantity, unit })
 * @returns { operations, changed: [{ name, from, to }] }
 *          operations are writeMany() steps: update a quantity, or delete a line
 */
export function planShoppingUpdates(listItems, boughtItems) {
  // Working copy of what's still needed on each line.
  const remaining = new Map(listItems.map((item) => [item.id, Number(item.quantity) || 1]));

  for (const bought of boughtItems) {
    const key = normalizeName(bought.name);
    if (!key) continue;
    const keyOf = (item) => item.ingredientKey || normalizeName(item.name);
    // Prefer an exact name match, then a close one ("green beans" ~ "cut green beans").
    const target =
      listItems.find((item) => remaining.get(item.id) > 0 && keyOf(item) === key) ||
      listItems.find((item) => remaining.get(item.id) > 0 && ingredientKeysMatch(keyOf(item), key));
    if (!target) continue;
    remaining.set(target.id, remaining.get(target.id) - amountBoughtInListUnit(bought, target));
  }

  const operations = [];
  const changed = [];
  for (const item of listItems) {
    const before = Number(item.quantity) || 1;
    const after = Math.round(remaining.get(item.id) * 100) / 100;
    if (after === before) continue;
    if (after <= 0.001) {
      operations.push({ op: "delete", collection: "shoppingList", id: item.id });
      changed.push({ name: item.name, from: before, to: 0 });
    } else {
      // Still need some: keep it on the list (unchecked) with the new amount.
      operations.push({ op: "update", collection: "shoppingList", id: item.id, data: { quantity: after, checked: false } });
      changed.push({ name: item.name, from: before, to: after });
    }
  }
  return { operations, changed };
}
