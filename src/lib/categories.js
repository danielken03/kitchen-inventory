// ------------------------------------------------------------------
// Grocery categories (used to group the pantry and the shopping list),
// plus a helper that guesses a category from a food's name.
// ------------------------------------------------------------------
import { normalizeName } from "./text.js";

/** The categories, in the order they appear on screen. */
export const CATEGORIES = [
  "Produce",
  "Meat & Seafood",
  "Dairy & Eggs",
  "Bakery & Bread",
  "Pantry Goods",
  "Spices & Seasonings",
  "Frozen",
  "Beverages",
  "Snacks",
  "Other",
];

/** The icon for each category (names from src/lib/iconPaths.js), to make lists easier to scan. */
export const CATEGORY_ICONS = {
  Produce: "carrot",
  "Meat & Seafood": "meat",
  "Dairy & Eggs": "milk",
  "Bakery & Bread": "bread",
  "Pantry Goods": "package",
  "Spices & Seasonings": "salt",
  Frozen: "snowflake",
  Beverages: "cup",
  Snacks: "cookie",
  Other: "bag",
};

/**
 * Keywords for guessing categories.
 *
 * ORDER MATTERS: the first category with a matching keyword wins.
 * That's why "Spices" comes before "Produce" (so "garlic powder" isn't
 * produce) and "Pantry Goods" comes before "Dairy" (so "peanut butter"
 * isn't dairy).
 */
const CATEGORY_KEYWORDS = [
  ["Frozen", ["frozen", "ice cream", "popsicle", "frozen pizza"]],
  [
    "Spices & Seasonings",
    ["salt", "pepper flake", "black pepper", "powder", "paprika", "cumin", "oregano", "basil leaf",
     "thyme", "rosemary", "cinnamon", "nutmeg", "chili flake", "seasoning", "bay leaf", "spice",
     "dried", "vanilla extract", "extract"],
  ],
  [
    "Pantry Goods",
    ["peanut butter", "flour", "sugar", "rice", "pasta", "noodle", "spaghetti", "bean", "broth",
     "stock", "sauce", "oil", "vinegar", "canned", "can", "cereal", "oat", "honey", "syrup",
     "ketchup", "mustard", "mayo", "mayonnaise", "jam", "jelly", "baking soda", "baking powder",
     "yeast", "lentil", "quinoa", "breadcrumb", "tomato paste", "soup", "nut", "almond", "walnut"],
  ],
  ["Beverages", ["juice", "soda", "coffee", "tea", "water", "wine", "beer", "lemonade", "sparkling"]],
  ["Snacks", ["chip", "cracker", "cookie", "candy", "chocolate", "pretzel", "popcorn", "granola bar"]],
  ["Bakery & Bread", ["bread", "bun", "bagel", "tortilla", "roll", "croissant", "muffin", "pita", "naan"]],
  [
    "Dairy & Eggs",
    ["milk", "cheese", "butter", "yogurt", "cream", "egg", "sour cream", "cottage cheese",
     "half and half", "parmesan", "mozzarella", "cheddar"],
  ],
  [
    "Meat & Seafood",
    ["chicken", "beef", "pork", "turkey", "bacon", "sausage", "ham", "steak", "ground", "fish",
     "salmon", "tuna", "shrimp", "lamb", "meat", "tilapia", "cod", "crab"],
  ],
  [
    "Produce",
    ["apple", "banana", "orange", "lemon", "lime", "berry", "strawberry", "blueberry", "grape",
     "tomato", "potato", "onion", "garlic", "lettuce", "spinach", "kale", "carrot", "celery",
     "pepper", "cucumber", "broccoli", "cauliflower", "zucchini", "squash", "mushroom", "avocado",
     "cilantro", "parsley", "basil", "ginger", "corn", "pea", "green bean", "cabbage", "fruit",
     "vegetable", "herb", "scallion", "green onion", "peach", "pear", "mango", "pineapple", "melon"],
  ],
];

// Pre-normalize the keywords once so they compare cleanly with normalized names.
const NORMALIZED_KEYWORDS = CATEGORY_KEYWORDS.map(([category, keywords]) => [
  category,
  keywords.map(normalizeName),
]);

/**
 * Guesses a grocery category from a food name.
 *   guessCategory("Boneless chicken thighs") -> "Meat & Seafood"
 *   guessCategory("Garlic powder")           -> "Spices & Seasonings"
 */
export function guessCategory(name) {
  // Padding with spaces lets us match whole words only
  // (so "ham" doesn't match inside "graham").
  const paddedName = ` ${normalizeName(name)} `;

  for (const [category, keywords] of NORMALIZED_KEYWORDS) {
    if (keywords.some((keyword) => paddedName.includes(` ${keyword} `))) {
      return category;
    }
  }
  return "Other";
}

/**
 * Splits a list into category sections, in CATEGORIES order,
 * leaving out empty categories.
 * Returns: [{ category: "Produce", items: [...] }, ...]
 */
export function groupByCategory(items) {
  return CATEGORIES.map((category) => ({
    category,
    items: items.filter((item) => (item.category || "Other") === category),
  })).filter((section) => section.items.length > 0);
}
