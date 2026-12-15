// ------------------------------------------------------------------
// Reads the ingredient list from a recipe blog page.
//
// Most recipe blogs include a hidden, standardized copy of the recipe
// for Google (called "schema.org Recipe" data, stored as JSON-LD inside a
// <script type="application/ld+json"> tag). We look for that. It gives us
// a clean list of ingredient lines like "2 cups flour".
//
// If a page doesn't have it (or blocks us), we return null and the app
// shows that recipe greyed out with a "view on blog" link.
// ------------------------------------------------------------------

const PAGE_TIMEOUT_MS = 8000; // give up on slow pages after 8 seconds
const MAX_INGREDIENTS = 80;

/** Downloads a page and tries to read its recipe. Returns { title, ingredientLines } or null. */
async function readRecipeFromPage(url) {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; KitchenInventoryRecipeReader/1.0)",
        Accept: "text/html",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });

    if (!response.ok) return null;
    if (!(response.headers.get("content-type") || "").includes("html")) return null;

    const html = await response.text();
    return extractRecipeFromHtml(html);
  } catch (error) {
    // Timeouts, blocked requests, dead links... none of these are serious.
    console.log(`Couldn't read recipe from ${url}: ${error.message}`);
    return null;
  }
}

/** Finds schema.org Recipe data in a page's HTML. */
function extractRecipeFromHtml(html) {
  const scriptPattern = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  for (const match of html.matchAll(scriptPattern)) {
    let data;
    try {
      data = JSON.parse(match[1].trim());
    } catch {
      continue; // some sites have broken JSON - skip it
    }

    const recipe = findRecipeObject(data, 0);
    if (!recipe) continue;

    const rawIngredients = recipe.recipeIngredient || recipe.ingredients || [];
    const ingredientLines = (Array.isArray(rawIngredients) ? rawIngredients : [rawIngredients])
      .map(cleanText)
      .filter(Boolean)
      .slice(0, MAX_INGREDIENTS);

    if (ingredientLines.length > 0) {
      return {
        title: cleanText(recipe.name) || null,
        ingredientLines,
        instructions: readInstructions(recipe.recipeInstructions),
        servings: readServings(recipe.recipeYield),
        imageUrl: readImage(recipe.image),
      };
    }
  }

  return null;
}

/**
 * Instructions come in several shapes: one text block, a list of text,
 * a list of {"@type": "HowToStep", text}, or sections that contain steps.
 * This flattens them into numbered lines: "1. Preheat the oven..."
 */
function readInstructions(value) {
  const steps = [];
  const collect = (item) => {
    if (!item) return;
    if (typeof item === "string") return steps.push(cleanText(item));
    if (Array.isArray(item)) return item.forEach(collect);
    if (item.itemListElement) return collect(item.itemListElement); // a section of steps
    if (item.text) return steps.push(cleanText(item.text));
    if (item.name) return steps.push(cleanText(item.name));
  };
  collect(value);
  return steps
    .filter(Boolean)
    .slice(0, 60)
    .map((step, index) => `${index + 1}. ${step}`)
    .join("\n");
}

/** "4 servings", ["4", "4 servings"] or 4 -> "4" */
function readServings(value) {
  const first = Array.isArray(value) ? value[0] : value;
  const match = String(first ?? "").match(/\d+/);
  return match ? match[0] : "";
}

/** The image can be a link, a list of links, or {url: ...}. */
function readImage(value) {
  const first = Array.isArray(value) ? value[0] : value;
  if (!first) return "";
  const url = typeof first === "string" ? first : first.url || "";
  return /^https:\/\//.test(url) ? url : "";
}

/**
 * The recipe data can be nested in different ways depending on the blog
 * (inside an "@graph" list, inside "mainEntity", in an array...).
 * This searches through it for an object whose type is "Recipe".
 */
function findRecipeObject(data, depth) {
  if (!data || typeof data !== "object" || depth > 6) return null;

  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findRecipeObject(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const types = [].concat(data["@type"] || []);
  if (types.includes("Recipe")) return data;

  for (const value of Object.values(data)) {
    const found = findRecipeObject(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Removes HTML tags and common HTML codes like &amp; from text. */
function cleanText(value) {
  if (value == null) return "";
  return String(value)
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&frac12;/g, "½")
    .replace(/&frac14;/g, "¼")
    .replace(/&frac34;/g, "¾")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

module.exports = { readRecipeFromPage, extractRecipeFromHtml };
