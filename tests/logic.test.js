// ------------------------------------------------------------------
// Automatic checks for the app's logic. Run them with:  npm test
//
// Each test() runs a function with a known input and checks the answer
// with assert. If you change matching or parsing rules, run these to
// make sure nothing else broke. Add a test whenever you fix a bug.
// ------------------------------------------------------------------
import { test } from "node:test";
import assert from "node:assert/strict";

import { normalizeName } from "../src/lib/text.js";
import { parseIngredientLine } from "../src/lib/ingredientParser.js";
import { convertQuantity, formatTotals, totalByUnit } from "../src/lib/units.js";
import { guessCategory } from "../src/lib/categories.js";
import { ingredientKeysMatch, matchRecipe } from "../src/lib/matching.js";
import { groupPantryItems } from "../src/lib/pantryGroups.js";
import { manualRecipeToCommon } from "../src/lib/recipes.js";
import { cleanReceiptResult, cleanRecipeResult } from "../src/lib/aiResults.js";
import { cleanNutrition } from "../src/lib/nutrition.js";

test("normalizeName makes simple matching keys", () => {
  assert.equal(normalizeName("Chicken Breasts"), "chicken breast");
  assert.equal(normalizeName("  EGGS! "), "egg");
  assert.equal(normalizeName("Tomatoes"), "tomato");
  assert.equal(normalizeName("Cherries"), "cherry");
  assert.equal(normalizeName("Hummus"), "hummus");
});

test("parseIngredientLine splits amount, unit and name", () => {
  assert.deepEqual(
    pick(parseIngredientLine("2 1/2 cups all-purpose flour, sifted")),
    { quantity: 2.5, unit: "cup", name: "all-purpose flour" }
  );
  assert.deepEqual(pick(parseIngredientLine("1 (14 oz) can diced tomatoes")), { quantity: 1, unit: "can", name: "tomatoes" });
  assert.deepEqual(pick(parseIngredientLine("1½ Tbsp. olive oil")), { quantity: 1.5, unit: "tbsp", name: "olive oil" });
  assert.deepEqual(pick(parseIngredientLine("2-3 cloves garlic, minced")), { quantity: 2, unit: "clove", name: "garlic" });
  assert.deepEqual(pick(parseIngredientLine("2 large eggs")), { quantity: 2, unit: "", name: "eggs" });
});

test("units convert within the same family only", () => {
  assert.equal(convertQuantity(2, "cup", "tbsp"), 32);
  assert.equal(Math.round(convertQuantity(16, "oz", "lb") * 1000) / 1000, 1);
  assert.equal(convertQuantity(1, "cup", "lb"), null);
  assert.equal(formatTotals(totalByUnit([{ quantity: 1, unit: "lb" }, { quantity: 16, unit: "oz" }, { quantity: 2, unit: "count" }])), "2 lb + 2");
});

test("guessCategory picks sensible grocery sections", () => {
  assert.equal(guessCategory("Garlic powder"), "Spices & Seasonings");
  assert.equal(guessCategory("Peanut butter"), "Pantry Goods");
  assert.equal(guessCategory("Boneless chicken thighs"), "Meat & Seafood");
  assert.equal(guessCategory("Graham crackers"), "Snacks");
});

test("ingredientKeysMatch handles extra words and different foods", () => {
  assert.equal(ingredientKeysMatch("chicken breast", "boneless skinless chicken breast"), true);
  assert.equal(ingredientKeysMatch("butter", "unsalted butter"), true);
  assert.equal(ingredientKeysMatch("salt", "unsalted butter"), false);
  assert.equal(ingredientKeysMatch("butter", "peanut butter"), false);
  assert.equal(ingredientKeysMatch("garlic", "garlic powder"), false);
  assert.equal(ingredientKeysMatch("chicken", "chicken broth"), false);
  assert.equal(ingredientKeysMatch("cream", "heavy cream"), true);
  assert.equal(ingredientKeysMatch("cream", "ice cream"), false);
});

test("matchRecipe marks have / missing / staple", () => {
  const groups = groupPantryItems([
    { id: "a", name: "Chicken breast", quantity: 1, unit: "lb" },
    { id: "b", name: "Rice", quantity: 2, unit: "lb" },
  ]);
  const recipe = manualRecipeToCommon({
    id: "r1",
    title: "Test",
    ingredients: [
      { name: "boneless chicken breasts", quantity: 1, unit: "lb" },
      { name: "rice", quantity: 1, unit: "cup" },
      { name: "soy sauce", quantity: 2, unit: "tbsp" },
      { name: "salt", quantity: null, unit: "" },
    ],
  });
  const match = matchRecipe(recipe, groups, ["salt"]);
  assert.equal(match.status, "missing");
  assert.deepEqual(match.details.map((d) => d.state), ["have", "have", "missing", "staple"]);
});

test("AI receipt answers are cleaned up", () => {
  const items = cleanReceiptResult({
    items: [
      { name: "eggs", quantity: "1", unit: "dozen", category: "Dairy & Eggs", isFood: true },
      { name: "Paper towels", quantity: 1, unit: "package", category: "Other", isFood: false },
      { name: "Chicken breast", quantity: 2, unit: "lbs", category: "Meatz" },
      { name: "" },
    ],
  });
  assert.equal(items.length, 3);
  assert.deepEqual([items[0].name, items[0].quantity, items[0].unit], ["Eggs", "12", "count"]);
  assert.equal(items[1].include, false); // non-food starts unticked
  assert.equal(items[2].unit, "lb");
  assert.equal(items[2].category, "Meat & Seafood"); // bad category replaced by a guess
});

test("AI recipe answers are cleaned up", () => {
  const recipe = cleanRecipeResult({
    recipe: { title: "Soup", ingredients: [{ quantity: "1.5", unit: "cups", name: "broth" }, { name: "" }] },
  });
  assert.equal(recipe.title, "Soup");
  assert.deepEqual(recipe.ingredients, [{ quantity: "1.5", unit: "cup", name: "broth" }]);
});

test("cleanNutrition keeps only filled-in facts", () => {
  assert.deepEqual(cleanNutrition({ calories: "120", fat: "", servingSize: "4 oz", protein: "26.04" }), {
    servingSize: "4 oz",
    calories: 120,
    protein: 26,
  });
});

function pick({ quantity, unit, name }) {
  return { quantity, unit, name };
}

// ---- Receipt fixes (lib/receiptCorrections.js) ----
import {
  applyCorrections,
  buildCorrectionMap,
  buildKnownCodes,
  findCorrections,
  normalizeReceiptText,
} from "../src/lib/receiptCorrections.js";

test("normalizeReceiptText makes receipt lines comparable", () => {
  assert.equal(normalizeReceiptText(" gv  chkn-brst 2lb "), "GV CHKN BRST 2LB");
  assert.equal(normalizeReceiptText(""), "");
});

test("personal fixes win over the starter list", () => {
  const starter = [{ receiptText: "PBX MLK", name: "Milk", category: "Dairy & Eggs" }];
  const mine = [{ receiptText: "pbx mlk", name: "Whole milk", category: "Dairy & Eggs" }];
  const map = buildCorrectionMap(mine, starter);
  assert.equal(map.get("PBX MLK").name, "Whole milk");
  assert.ok(buildKnownCodes(map, [{ code: "GV", meaning: "Great Value" }]).includes("PBX MLK = Whole milk"));
});

test("known receipt lines get the remembered name after a scan", () => {
  const map = buildCorrectionMap([{ receiptText: "GV CHKN BRST", name: "chicken breast", category: "Meat & Seafood" }], []);
  const [known, unknown] = applyCorrections(
    [
      { receiptText: "GV CHKN-BRST", name: "Chicken", category: "Other" },
      { receiptText: "HVY CRM", name: "Heavy cream", category: "Dairy & Eggs" },
    ],
    map
  );
  assert.deepEqual([known.name, known.category, known.fromKnownList], ["Chicken breast", "Meat & Seafood", true]);
  assert.equal(unknown.fromKnownList, undefined);
});

test("findCorrections saves only real fixes", () => {
  const scanned = [
    { receiptText: "GV CHKN BRST", name: "Chicken", category: "Meat & Seafood" },
    { receiptText: "BNNA", name: "Banana", category: "Produce" },
    { receiptText: "PPR TWL", name: "Paper towels", category: "Other" },
    { receiptText: "", name: "Mystery", category: "Other" },
  ];
  const edited = [
    { ...scanned[0], name: "Chicken breast", include: true }, // renamed -> fix
    { ...scanned[1], name: "banana", include: true }, //          same name, different case -> no fix
    { ...scanned[2], name: "Napkins", include: false }, //       unticked -> ignored
    { ...scanned[3], name: "Soup", include: true }, //           no receipt text -> ignored
    { receiptText: "", name: "Added by hand", category: "Other", include: true }, // added row -> ignored
  ];
  const fixes = findCorrections(scanned, edited, "Publix");
  assert.equal(fixes.length, 1);
  assert.deepEqual([fixes[0].receiptText, fixes[0].name, fixes[0].store], ["GV CHKN BRST", "Chicken breast", "Publix"]);
});
