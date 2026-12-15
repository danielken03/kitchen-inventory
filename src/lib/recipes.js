// ------------------------------------------------------------------
// Your own recipes and Pinterest pins are stored differently in the
// database. These helpers convert both into ONE common shape, so the
// recipe list, matching, and detail page can treat them the same way.
//
// Common recipe shape:
// {
//   id, source: "manual" | "pinterest",
//   title, imageUrl, link, boardName,
//   readable: true/false,        // do we know the ingredients?
//   ingredients: [{ name, quantity, unit, original }],
//   servings, instructions, notes  // (your own recipes only)
//   isSample                       // true for the example recipes
// }
// ------------------------------------------------------------------
import { parseIngredientLine } from "./ingredientParser.js";
import { formatQuantity } from "./units.js";

/** Builds readable text like "2 cup flour" from an ingredient row. */
export function ingredientToText(ingredient) {
  const amount = ingredient.quantity != null ? formatQuantity(ingredient.quantity, ingredient.unit) : "";
  return [amount, ingredient.name].filter(Boolean).join(" ");
}

/** Converts a recipe the user typed in. */
export function manualRecipeToCommon(recipe) {
  const ingredients = (recipe.ingredients || [])
    .filter((ingredient) => ingredient.name?.trim())
    .map((ingredient) => ({
      name: ingredient.name.trim(),
      quantity: ingredient.quantity ?? null,
      unit: ingredient.unit || "",
      original: ingredientToText(ingredient),
    }));

  return {
    id: recipe.id,
    source: "manual",
    title: recipe.title || "Untitled recipe",
    imageUrl: recipe.imageUrl || null,
    link: recipe.sourceUrl || null, // the original web page, if it was imported
    boardName: null,
    readable: ingredients.length > 0,
    ingredients,
    servings: recipe.servings || "",
    instructions: recipe.instructions || "",
    notes: recipe.notes || "",
    isSample: recipe.sample === true,
  };
}

/**
 * Converts a saved Pinterest pin. The Cloud Function stores the raw
 * ingredient lines it found on the blog (like "2 cups flour"); we
 * parse them here.
 */
export function pinToCommon(pin) {
  const lines = pin.ingredientLines || [];

  return {
    id: pin.id,
    source: "pinterest",
    title: pin.recipeTitle || pin.title || "Untitled pin",
    imageUrl: pin.imageUrl || null,
    link: pin.link || null,
    boardName: pin.boardName || null,
    readable: pin.readable === true && lines.length > 0,
    ingredients: lines.map(parseIngredientLine),
    servings: "",
    instructions: "",
    notes: pin.description || "",
    isSample: false,
  };
}

/** Gets the website name from a link: "https://www.foodblog.com/x" -> "foodblog.com" */
export function siteNameFromLink(link) {
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return "the original site";
  }
}
