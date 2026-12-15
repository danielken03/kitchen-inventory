// ------------------------------------------------------------------
// Example data for trying the app out ("Load sample kitchen").
//
// Every example is saved with `sample: true`, so Settings can remove
// just the examples later without touching anything you added yourself.
// ------------------------------------------------------------------

export const SAMPLE_PANTRY = [
  {
    name: "Chicken breast",
    quantity: 2,
    unit: "lb",
    category: "Meat & Seafood",
    productName: "Boneless Skinless Chicken Breast (example)",
    brand: "Example Farms",
    nutrition: { servingSize: "4 oz", calories: 120, protein: 26, fat: 1.5, carbs: 0, sodium: 60 },
  },
  { name: "Rice", quantity: 2, unit: "lb", category: "Pantry Goods" },
  { name: "Eggs", quantity: 12, unit: "count", category: "Dairy & Eggs" },
  { name: "Milk", quantity: 1, unit: "gal", category: "Dairy & Eggs" },
  { name: "Butter", quantity: 1, unit: "lb", category: "Dairy & Eggs" },
  { name: "Shredded cheddar", quantity: 8, unit: "oz", category: "Dairy & Eggs" },
  { name: "Yellow onion", quantity: 3, unit: "count", category: "Produce" },
  { name: "Garlic", quantity: 1, unit: "count", category: "Produce" },
  { name: "Spinach", quantity: 5, unit: "oz", category: "Produce" },
  { name: "Pasta", quantity: 1, unit: "lb", category: "Pantry Goods" },
  { name: "Diced tomatoes", quantity: 2, unit: "can", category: "Pantry Goods" },
  { name: "Tortillas", quantity: 10, unit: "count", category: "Bakery & Bread" },
];

export const SAMPLE_STAPLES = ["Salt", "Black pepper", "Olive oil"];

export const SAMPLE_RECIPES = [
  {
    title: "Chicken fried rice (example)",
    servings: "4",
    ingredients: [
      { quantity: 8, unit: "oz", name: "chicken breast" },
      { quantity: 2, unit: "cup", name: "rice" },
      { quantity: 2, unit: "", name: "eggs" },
      { quantity: 1, unit: "", name: "onion" },
      { quantity: 3, unit: "tbsp", name: "soy sauce" },
      { quantity: 1, unit: "tbsp", name: "olive oil" },
    ],
    instructions:
      "1. Cook the rice ahead and let it cool.\n2. Cook the diced chicken in oil until done, then set aside.\n3. Scramble the eggs, add onion, rice, chicken and soy sauce.\n4. Stir-fry until hot.",
    notes: "Example recipe from the sample kitchen.",
  },
  {
    title: "Cheesy scrambled eggs (example)",
    servings: "2",
    ingredients: [
      { quantity: 4, unit: "", name: "eggs" },
      { quantity: 2, unit: "tbsp", name: "milk" },
      { quantity: 1, unit: "tbsp", name: "butter" },
      { quantity: 0.25, unit: "cup", name: "shredded cheddar" },
      { quantity: null, unit: "", name: "salt" },
    ],
    instructions: "1. Whisk eggs and milk.\n2. Melt butter over low heat.\n3. Stir gently until just set, then fold in the cheese.",
    notes: "Example recipe from the sample kitchen.",
  },
  {
    title: "Creamy spinach pasta (example)",
    servings: "4",
    ingredients: [
      { quantity: 1, unit: "lb", name: "pasta" },
      { quantity: 1, unit: "cup", name: "heavy cream" },
      { quantity: 3, unit: "clove", name: "garlic" },
      { quantity: 5, unit: "oz", name: "spinach" },
      { quantity: 0.5, unit: "cup", name: "parmesan" },
    ],
    instructions: "1. Boil the pasta.\n2. Warm garlic in butter, add cream and simmer.\n3. Stir in spinach and parmesan, then the pasta.",
    notes: "Example recipe from the sample kitchen.",
  },
];

export const SAMPLE_SHOPPING = [
  { name: "Bananas", quantity: 6 },
  { name: "Greek yogurt", quantity: 2 },
];
