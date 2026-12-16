// ------------------------------------------------------------------
// Barcode lookup with Open Food Facts (Firebase version only).
//
// Open Food Facts (openfoodfacts.org) is a free, volunteer-built
// database of packaged foods, searchable by the UPC barcode number.
// No account or key is needed, and the browser can ask it directly.
//
// Reading barcodes uses the "barcode-detector" library (built on ZXing).
// It works the same in every browser, iPhone Safari included, so the
// camera can read barcodes live (components/BarcodeScanner.jsx) or from
// a photo. Its reading engine is a small WebAssembly file that ships
// with the site (no outside download).
// ------------------------------------------------------------------
import { BarcodeDetector, prepareZXingModule } from "barcode-detector/ponyfill";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import { capitalize } from "../lib/text.js";
import { guessCategory } from "../lib/categories.js";
import { emptyNutrition } from "../lib/nutrition.js";

// Load the reading engine from our own site instead of a CDN.
prepareZXingModule({
  overrides: {
    locateFile: (path, prefix) => (path.endsWith(".wasm") ? wasmUrl : prefix + path),
  },
});

// Grocery barcodes: UPC (US) and EAN (most other countries).
const FORMATS = ["upc_a", "upc_e", "ean_13", "ean_8"];
let detector = null;
function getDetector() {
  detector ??= new BarcodeDetector({ formats: FORMATS });
  return detector;
}

/**
 * Looks for a barcode in an image, video frame or photo file.
 * Returns the digits, or null if there isn't a readable barcode.
 */
export async function readBarcode(source) {
  const image = source instanceof Blob ? await createImageBitmap(source) : source;
  const codes = await getDetector().detect(image);
  return codes[0]?.rawValue || null;
}

/** Finds the barcode number in a photo, or returns null. */
export async function readBarcodeFromPhoto(file) {
  return readBarcode(file);
}

const API = "https://world.openfoodfacts.org/api/v2/product";
const FIELDS = [
  "product_name",
  "generic_name",
  "brands",
  "product_quantity",
  "product_quantity_unit",
  "quantity",
  "serving_size",
  "nutriments",
].join(",");

/**
 * Looks up a barcode. Returns form values for the add-item form, or null
 * if the product isn't in the database.
 */
export async function lookupBarcode(barcode) {
  const digits = String(barcode).replace(/\D/g, "");
  if (digits.length < 8) throw new Error("A barcode number has 8 to 14 digits.");

  const response = await fetch(`${API}/${digits}.json?fields=${FIELDS}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("The barcode database didn't answer. Try again in a minute.");

  const data = await response.json();
  if (data.status !== 1 || !data.product) return null;

  const product = data.product;
  const brand = (product.brands || "").split(",")[0].trim();
  const productName = [brand, product.product_name].filter(Boolean).join(" ");
  const name = capitalize(product.generic_name || product.product_name || "");

  return {
    name,
    productName,
    brand,
    barcode: digits,
    ...packageSize(product),
    category: guessCategory(name),
    nutrition: nutritionFrom(product),
  };
}

/** Package size: Open Food Facts gives grams or milliliters. */
function packageSize(product) {
  const quantity = Number(product.product_quantity);
  const unit = String(product.product_quantity_unit || "g").toLowerCase();
  if (!quantity) return { quantity: "1", unit: "count" };
  return { quantity: String(quantity), unit: unit === "ml" ? "ml" : "g" };
}

/** Nutrition per serving when available, otherwise per 100 g. */
function nutritionFrom(product) {
  const n = product.nutriments || {};
  const perServing = n["energy-kcal_serving"] != null;
  const suffix = perServing ? "_serving" : "_100g";
  const value = (key) => (n[key + suffix] == null ? "" : String(Math.round(n[key + suffix] * 10) / 10));
  // Sodium is stored in grams there; the app shows milligrams.
  const sodiumGrams = n["sodium" + suffix];

  return {
    ...emptyNutrition(),
    servingSize: perServing ? product.serving_size || "" : "100 g",
    calories: value("energy-kcal"),
    protein: value("proteins"),
    fat: value("fat"),
    carbs: value("carbohydrates"),
    sugar: value("sugars"),
    fiber: value("fiber"),
    sodium: sodiumGrams == null ? "" : String(Math.round(sodiumGrams * 1000)),
  };
}
