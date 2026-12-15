// ------------------------------------------------------------------
// The "always have" list: ingredients you never want flagged as missing
// and never want subtracted after cooking (salt, oil, etc.).
//
// Each staple's id is made from its name ("Olive oil" -> "olive-oil"),
// so adding the same staple twice just updates one entry.
// ------------------------------------------------------------------
import backend from "@backend";
import { capitalize, normalizeName } from "../lib/text.js";
import { idFromText } from "../lib/ids.js";

export async function addStaple(uid, name) {
  const ingredientKey = normalizeName(name);
  if (!ingredientKey) return;

  await backend.set(uid, "staples", idFromText(ingredientKey), {
    name: capitalize(name.trim()),
    ingredientKey,
  });
}

export async function removeStaple(uid, staple) {
  await backend.remove(uid, "staples", staple.id);
}
