// ------------------------------------------------------------------
// Everything that changes the shopping list.
// ------------------------------------------------------------------
import backend from "@backend";
import { capitalize, normalizeName } from "../lib/text.js";
import { guessCategory } from "../lib/categories.js";
import { buildPantryRecord } from "./pantryService";

function buildListRecord(item) {
  const name = capitalize(item.name.trim());
  return {
    name,
    ingredientKey: normalizeName(name),
    quantity: Number(item.quantity) || 1,
    unit: item.unit || "",
    category: item.category || guessCategory(name),
    checked: false,
    addedAt: Date.now(),
    ...(item.sample ? { sample: true } : {}),
  };
}

/** Adds one item typed into the list. */
export async function addShoppingItem(uid, item) {
  if (!item.name.trim()) return;
  await backend.add(uid, "shoppingList", buildListRecord(item));
}

/**
 * Adds ingredients to the list (e.g. a recipe's missing ones).
 * Skips anything already on the list and not checked off yet.
 * Returns how many were added.
 */
export async function addIngredientsToList(uid, ingredients, currentList) {
  const alreadyOnList = new Set(currentList.filter((item) => !item.checked).map((item) => item.ingredientKey));
  const operations = [];

  for (const ingredient of ingredients) {
    const key = normalizeName(ingredient.name);
    if (!key || alreadyOnList.has(key)) continue;
    alreadyOnList.add(key);
    operations.push({ op: "set", collection: "shoppingList", data: buildListRecord({ name: ingredient.name }) });
  }

  await backend.writeMany(uid, operations);
  return operations.length;
}

export async function toggleShoppingItem(uid, item) {
  await backend.update(uid, "shoppingList", item.id, { checked: !item.checked });
}

export async function changeShoppingQuantity(uid, item, change) {
  const newQuantity = Math.max(1, (Number(item.quantity) || 1) + change);
  await backend.update(uid, "shoppingList", item.id, { quantity: newQuantity });
}

export async function deleteShoppingItem(uid, itemId) {
  await backend.remove(uid, "shoppingList", itemId);
}

/** Removes every checked-off item. */
export async function clearCheckedItems(uid, items) {
  await backend.writeMany(
    uid,
    items.filter((item) => item.checked).map((item) => ({ op: "delete", collection: "shoppingList", id: item.id }))
  );
}

/**
 * "Home from the store": moves every checked-off item into the pantry
 * and removes it from the list.
 */
export async function moveCheckedToPantry(uid, items) {
  const operations = [];
  for (const item of items.filter((listItem) => listItem.checked)) {
    operations.push({
      op: "set",
      collection: "pantry",
      data: buildPantryRecord({
        name: item.name,
        quantity: item.quantity,
        unit: item.unit || "count",
        category: item.category,
      }),
    });
    operations.push({ op: "delete", collection: "shoppingList", id: item.id });
  }
  await backend.writeMany(uid, operations);
}
