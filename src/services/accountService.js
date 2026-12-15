// ------------------------------------------------------------------
// Whole-account actions from the Settings page:
//   loadSampleKitchen   -> adds example data to try the app with
//   removeSampleData    -> removes only the examples
//   clearAllData        -> removes everything (a fresh start)
// ------------------------------------------------------------------
import backend from "@backend";
import { capitalize, normalizeName } from "../lib/text.js";
import { idFromText } from "../lib/ids.js";
import { guessCategory } from "../lib/categories.js";
import { SAMPLE_PANTRY, SAMPLE_RECIPES, SAMPLE_SHOPPING, SAMPLE_STAPLES } from "../lib/sampleKitchen.js";
import { buildPantryRecord } from "./pantryService";

export async function loadSampleKitchen(uid) {
  const now = Date.now();
  const operations = [
    ...SAMPLE_PANTRY.map((item) => ({
      op: "set",
      collection: "pantry",
      data: buildPantryRecord({ ...item, sample: true }),
    })),
    ...SAMPLE_STAPLES.map((name) => ({
      op: "set",
      collection: "staples",
      id: idFromText(normalizeName(name)),
      data: { name, ingredientKey: normalizeName(name), sample: true },
    })),
    ...SAMPLE_RECIPES.map((recipe) => ({
      op: "set",
      collection: "recipes",
      data: { ...recipe, sourceUrl: "", imageUrl: "", createdAt: now, updatedAt: now, sample: true },
    })),
    ...SAMPLE_SHOPPING.map((item) => ({
      op: "set",
      collection: "shoppingList",
      data: {
        name: capitalize(item.name),
        ingredientKey: normalizeName(item.name),
        quantity: item.quantity,
        unit: "",
        category: guessCategory(item.name),
        checked: false,
        addedAt: now,
        sample: true,
      },
    })),
  ];
  await backend.writeMany(uid, operations);
}

/** `collections` is DataContext's rawCollections: { pantry: [...], recipes: [...], ... } */
export async function removeSampleData(uid, collections) {
  await deleteWhere(uid, collections, (item) => item.sample === true);
}

export async function clearAllData(uid, collections) {
  // Pinterest pins are managed by the Pinterest sync, so they stay.
  const { pinterestPins, ...ownData } = collections;
  await deleteWhere(uid, ownData, () => true);
}

async function deleteWhere(uid, collections, shouldDelete) {
  const operations = [];
  for (const [collection, items] of Object.entries(collections)) {
    for (const item of items) {
      if (shouldDelete(item)) operations.push({ op: "delete", collection, id: item.id });
    }
  }
  await backend.writeMany(uid, operations);
}

/** How many example items are currently saved. */
export function countSampleItems(collections) {
  return Object.values(collections).reduce((total, items) => total + items.filter((i) => i.sample).length, 0);
}
