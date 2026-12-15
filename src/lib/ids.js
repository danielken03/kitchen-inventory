// ------------------------------------------------------------------
// Makes a new unique id for a database entry, like "mh2k9x1q-4f7a2c".
//
// It uses only letters, numbers and a dash, which every database we use
// accepts. The first part is the current time, so ids made later sort
// later; the second part is random, so two ids made at the same moment
// still differ.
// ------------------------------------------------------------------
export function newId() {
  const timePart = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${timePart}-${randomPart}`;
}

/**
 * Turns any text into a safe id: "Olive oil" -> "olive-oil".
 * Used for staples, so adding "Salt" twice updates the same entry.
 */
export function idFromText(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || newId();
}
