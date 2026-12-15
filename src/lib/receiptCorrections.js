// ------------------------------------------------------------------
// Receipt corrections: how the app learns what receipt lines mean.
//
// Two sources, both invisible to users:
//   1. The STARTER LIST (src/data/receiptStarterList.json), built into
//      the app for everyone.
//   2. Each person's OWN FIXES, saved automatically when they correct a
//      scanned item on the review screen (collection "receiptCorrections").
//
// They're used twice on every receipt scan:
//   - BEFORE: sent to the AI as hints ("GV CHKN BRST = Chicken breast").
//   - AFTER: any line that exactly matches a known line gets the known
//     name and category, so a fix sticks even if the AI guesses differently.
// Personal fixes win over the starter list.
// ------------------------------------------------------------------
import starterList from "../data/receiptStarterList.json" with { type: "json" };
import { capitalize } from "./text.js";

/**
 * Makes receipt text comparable: "GV  Chkn-Brst 2LB" -> "GV CHKN BRST 2LB".
 * Uppercase, punctuation to spaces, single spaces.
 */
export function normalizeReceiptText(text) {
  return String(text || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

/**
 * Combines the starter list's items with the person's own fixes into one
 * lookup: normalized receipt text -> { name, category }.
 * Own fixes are added last, so they replace starter entries for the same line.
 */
export function buildCorrectionMap(personalCorrections = [], starterItems = starterList.items) {
  const map = new Map();
  for (const entry of [...starterItems, ...personalCorrections]) {
    const key = normalizeReceiptText(entry.receiptText);
    if (key && entry.name) map.set(key, { name: entry.name, category: entry.category });
  }
  return map;
}

/**
 * The hint lines sent to the AI with each receipt scan, e.g.
 *   "GV = Great Value (Walmart store brand)"
 *   "GV CHKN BRST 2LB = Chicken breast"
 * Capped so the instructions stay a reasonable size.
 */
export function buildKnownCodes(correctionMap, codes = starterList.codes, limit = 300) {
  const lines = codes.map((entry) => `${entry.code} = ${entry.meaning}`);
  for (const [receiptText, known] of correctionMap) {
    lines.push(`${receiptText} = ${known.name}`);
  }
  // Keep the newest fixes (they're last) if the list is too long.
  return lines.length > limit ? lines.slice(lines.length - limit) : lines;
}

/**
 * After a scan: replaces name and category on any item whose receipt line
 * is already known. Marks those items `fromKnownList` so the review screen
 * can say "Remembered from your earlier fix".
 */
export function applyCorrections(items, correctionMap) {
  return items.map((item) => {
    const known = correctionMap.get(normalizeReceiptText(item.receiptText));
    if (!known) return item;
    return {
      ...item,
      name: capitalize(known.name),
      category: known.category || item.category,
      fromKnownList: true,
    };
  });
}

/**
 * When the review screen is saved: finds the items the person corrected.
 * `originals` are the items as scanned; `edited` are the same items after
 * the person's changes (same order). Only items with receipt text, whose
 * name or category changed, count as fixes.
 * Returns records ready to save: { receiptText, name, category, store, savedAt }.
 */
export function findCorrections(originals, edited, store = null) {
  const corrections = [];
  edited.forEach((item, index) => {
    const original = originals[index];
    if (!original || !item.include) return;

    const receiptText = normalizeReceiptText(original.receiptText);
    const name = item.name.trim();
    if (!receiptText || !name) return;

    const nameChanged = name.toLowerCase() !== original.name.trim().toLowerCase();
    const categoryChanged = item.category !== original.category;
    if (nameChanged || categoryChanged) {
      corrections.push({ receiptText, name: capitalize(name), category: item.category, store: store || "", savedAt: Date.now() });
    }
  });
  return corrections;
}
