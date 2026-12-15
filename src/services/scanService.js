// ------------------------------------------------------------------
// Reading groceries from photos with AI.
//
//   scanReceipt(photos, knownNames, corrections) -> list of items for the review screen
//   scanLabel(photo, knownNames)   -> one item (with nutrition facts)
//
// "knownNames" are the names already in your pantry ("Chicken breast",
// "Eggs"...). The AI is asked to reuse them, so new packages group with
// what you already have instead of creating "Chicken breasts" next to
// "Chicken breast".
//
// The photo is shrunk first (see lib/images.js), then sent to the AI
// through the backend: a Cloud Function in the Firebase version, Claude
// itself in the hosted copy.
// ------------------------------------------------------------------
import backend from "@backend";
import { shrinkImage } from "../lib/images.js";
import { cleanLabelResult, cleanReceiptResult } from "../lib/aiResults.js";
import { applyCorrections, buildKnownCodes } from "../lib/receiptCorrections.js";

/**
 * `correctionMap` comes from buildCorrectionMap() in lib/receiptCorrections.js:
 * the starter list plus this person's own earlier fixes. It's used twice:
 * sent to the AI as hints, then applied to the answer so known lines always
 * get the remembered name.
 */
export async function scanReceipt(photoFiles, knownNames = [], correctionMap = new Map()) {
  // A long receipt can arrive as several photos (sections, top to bottom).
  // Each is shrunk on its own, so every section keeps readable text, and
  // all of them go to the AI together so it can skip items that appear twice
  // where photos overlap.
  const files = Array.isArray(photoFiles) ? photoFiles : [photoFiles];
  const images = await Promise.all(files.map((file) => shrinkImage(file, 2000)));
  const knownCodes = buildKnownCodes(correctionMap);
  const result = await backend.aiExtract("receipt", { images, knownNames, knownCodes });
  return { store: result?.store || null, items: applyCorrections(cleanReceiptResult(result), correctionMap) };
}

export async function scanLabel(photoFile, knownNames = []) {
  const image = await shrinkImage(photoFile, 1600);
  const result = await backend.aiExtract("label", { images: [image], knownNames });
  return cleanLabelResult(result);
}
