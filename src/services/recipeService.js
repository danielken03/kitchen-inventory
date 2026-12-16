// ------------------------------------------------------------------
// Saving, editing, deleting and importing your own recipes.
// ------------------------------------------------------------------
import backend from "@backend";
import { cleanRecipeResult } from "../lib/aiResults.js";

/** Cleans up the form values before saving. */
function buildRecipeRecord(recipe) {
  return {
    title: recipe.title.trim(),
    servings: recipe.servings?.toString().trim() || "",
    ingredients: recipe.ingredients
      .filter((row) => row.name.trim()) // skip empty rows
      .map((row) => ({
        name: row.name.trim(),
        quantity: row.quantity === "" || row.quantity == null ? null : Number(row.quantity),
        unit: row.unit || "",
      })),
    instructions: recipe.instructions?.trim() || "",
    notes: recipe.notes?.trim() || "",
    sourceUrl: recipe.sourceUrl || "", // where it came from, if imported
    imageUrl: recipe.imageUrl || "",
    updatedAt: Date.now(),
  };
}

/** Saves a new recipe and returns its new id. */
export async function addRecipe(uid, recipe) {
  return backend.add(uid, "recipes", { ...buildRecipeRecord(recipe), createdAt: Date.now() });
}

export async function updateRecipe(uid, recipeId, recipe) {
  await backend.update(uid, "recipes", recipeId, buildRecipeRecord(recipe));
}

export async function deleteRecipe(uid, recipeId) {
  await backend.remove(uid, "recipes", recipeId);
}

/**
 * Removes several recipes at once (the Select mode on the Recipes page).
 *   - Your own recipes are deleted.
 *   - Pinterest pins are hidden instead, so the next sync doesn't bring
 *     them back. Nothing changes on Pinterest itself.
 */
export async function removeRecipes(uid, recipes) {
  await backend.writeMany(
    uid,
    recipes.map((recipe) =>
      recipe.source === "pinterest"
        ? { op: "update", collection: "pinterestPins", id: recipe.id, data: { hidden: true } }
        : { op: "delete", collection: "recipes", id: recipe.id }
    )
  );
}

/**
 * Pasted recipe text -> form values, using the AI.
 * Returns { title, servings, ingredients: [{quantity, unit, name}], instructions, notes }
 */
export async function readRecipeText(text) {
  const result = await backend.aiExtract("recipeText", { text });
  return cleanRecipeResult(result);
}

/**
 * A web link -> form values (Firebase version only).
 * The server visits the page and reads the recipe data the blog includes for Google.
 */
export async function importRecipeFromUrl(url) {
  const result = await backend.callServer("importRecipeFromUrl", { url }, { featureName: "Recipe import" });
  return {
    title: result.title || "",
    servings: result.servings || "",
    ingredientLines: result.ingredientLines || [],
    instructions: result.instructions || "",
    imageUrl: result.imageUrl || "",
    sourceUrl: url,
  };
}
