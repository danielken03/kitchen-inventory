// ------------------------------------------------------------------
// Saves a person's receipt fixes (see lib/receiptCorrections.js).
//
// Each fix is saved under an id made from the receipt line, so fixing
// the same line again just updates it instead of adding a duplicate.
// ------------------------------------------------------------------
import backend from "@backend";
import { idFromText } from "../lib/ids.js";

export async function saveCorrections(uid, corrections) {
  if (corrections.length === 0) return;
  await backend.writeMany(
    uid,
    corrections.map((correction) => ({
      op: "set",
      collection: "receiptCorrections",
      id: idFromText(correction.receiptText),
      data: correction,
    }))
  );
}

/**
 * The owner's fixes in the starter-list format, ready to paste into
 * src/data/receiptStarterList.json ("items").
 */
export function correctionsAsStarterItems(corrections) {
  const items = [...corrections]
    .sort((a, b) => a.receiptText.localeCompare(b.receiptText))
    .map(({ receiptText, name, category }) => ({ receiptText, name, category }));
  return items.map((item) => `    ${JSON.stringify(item)}`).join(",\n");
}
