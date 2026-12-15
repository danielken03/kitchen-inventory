# 6. Making changes

Step-by-step recipes for the changes you're most likely to want. After any change:

```bash
npm test        # if you touched src/lib
npm run dev     # look at it in the browser
```

---

## Change the colors or fonts

Open `src/styles.css`. The top section lists every color as a **token**:

```css
--color-primary: #2d6a4f;   /* basil green: main buttons, active tab */
--color-missing: #c2412d;   /* tomato red: missing ingredients */
```

Change the value once and it changes everywhere. Each color is listed **twice more** further down (inside `@media (prefers-color-scheme: dark)` and `:root[data-theme="dark"]`); those are the dark-mode versions. Update both dark blocks the same way.

Fonts: `--font-heading` and `--font-body`, plus the Google Fonts `<link>` in `index.html` (and in `scripts/build-hosted.mjs` for the hosted copy).

## Change an icon

Icons are drawn by `src/components/Icon.jsx` from the outlines in `src/lib/iconPaths.js` (copied from the free Tabler Icons set).

- **Use a different existing icon:** change the name where it's used, e.g. `icon: "fridge"` in `LINKS` in `src/components/NavBar.jsx`, or a category's entry in `CATEGORY_ICONS` in `src/lib/categories.js`.
- **Add a new icon:** find it at https://tabler.io/icons (outline style), open its SVG code, and copy each `<path d="...">` value into a new entry in `iconPaths.js`:

  ```js
  pizza: [
    "M12 21.5c-3.04 0 -5.952 -.714 -8.5 -1.983l8.5 -16.517l8.5 16.517a19.09 19.09 0 0 1 -8.5 1.983z",
    "M5.38 17.263a10.258 10.258 0 0 0 13.24 .007",
    ...
  ],
  ```

  Then use it anywhere with `<Icon name="pizza" />`.

## Grow the receipt starter list

The starter list (`src/data/receiptStarterList.json`) teaches every user's app what receipt lines mean. To add to it from your own receipts:

1. Make sure you're the owner. In the hosted copy, you already are. In the Firebase version, add your Google email to `OWNER_EMAILS` in `src/appConfig.js`.
2. Scan a receipt. On the review screen, fix any wrong name or category.
3. For old receipts, tap **Save fixes only**: the fixes are remembered and nothing is added to your pantry. For today's shopping, tap **Add … to pantry** as usual (fixes are saved either way).
4. Repeat for your stack of receipts.
5. **Settings → Receipt starter list → Copy for the starter list.** Paste what's copied inside the `"items": [ ]` brackets in `src/data/receiptStarterList.json` (if the list already has entries, put a comma after the last one first).
6. `npm test`, then rebuild and deploy (or ask Claude to merge it and republish the hosted copy).

Look the list over before pasting: these names are what every user sees, so fix anything that's only your personal preference.

To add a general abbreviation instead of a whole line, add it to `codes`, e.g. `{ "code": "SMPL TRTH", "meaning": "Simple Truth (Kroger brand)" }`.

## Rename the app

`APP_NAME` in `src/appConfig.js`, the `<title>` in `index.html`, and the `<title>` line in `scripts/build-hosted.mjs`.

## Add a grocery category

1. `src/lib/categories.js`: add it to `CATEGORIES` (position = display order), give it an icon in `CATEGORY_ICONS`, and add keywords to `CATEGORY_KEYWORDS` (remember the first matching category wins).
2. `functions/aiPrompts.json`: add it to the "category: exactly one of:" lines in `receipt` and `label`, so the AI can use it.
3. `npm test`, then add a `guessCategory` example for it in `tests/logic.test.js`.

## Add a unit

1. `src/lib/units.js`: add it to `UNIT_OPTIONS` (dropdowns) and to `UNIT_ALIASES` (ways it's written in recipes).
2. If it converts to others, add it to `WEIGHT_IN_GRAMS` or `VOLUME_IN_ML`.
3. Add it to the unit lists in `functions/aiPrompts.json`.

## Fix a wrong recipe match

**Two different foods match** (like "butter" and "peanut butter" did): add the word that makes the difference to `FOOD_CHANGING_WORDS` in `src/lib/matching.js`. Words are compared after `normalizeName`, so use the singular ("chip", not "chips").

**The same food doesn't match** (like "scallion" vs "green onion"): the simplest fix is renaming the pantry item to match your recipes (tap the item → **Rename / category**). For a permanent fix, add a small synonyms table in `matching.js` that maps one key to another before comparing, and add a test.

Always add the example to `tests/logic.test.js` under "ingredientKeysMatch", then `npm test`.

## Change what the AI does when scanning

Edit `functions/aiPrompts.json`. Each prompt is a list of lines, read top to bottom by the AI. For example, to keep store brands out of the product name, add a line to `receipt`:

```json
"- Leave productName empty for store brands.",
```

Then:
- **Full version:** `firebase deploy --only functions:aiExtract`
- **Hosted copy:** `npm run build:hosted` and republish.

If you change the **shape** of the JSON (a new field), also update `src/lib/aiResults.js` to read it.

## Add a nutrition fact

Add one entry to `NUTRITION_FIELDS` in `src/lib/nutrition.js`, e.g.

```js
{ key: "saturatedFat", label: "Saturated fat", unit: "g" },
```

The form, details and cleanup pick it up automatically. To have scans fill it in, add it to the `nutrition` list in the `label` prompt, and to `nutritionFrom()` in `src/services/barcodeService.js` (Open Food Facts calls it `saturated-fat`).

## Add a new page

1. Create `src/pages/MyPage.jsx`:

   ```jsx
   import { useData } from "../context/DataContext";

   export default function MyPage() {
     const { pantryGroups } = useData();
     return (
       <div>
         <h1>My page</h1>
         <p>You have {pantryGroups.length} items.</p>
       </div>
     );
   }
   ```

2. In `src/App.jsx`, import it and add a route: `<Route path="/mine" element={<MyPage />} />`.
3. To put it in the bottom bar, add it to `LINKS` in `src/components/NavBar.jsx` (the bar is a 4-column grid; change `repeat(4, 1fr)` in `.navbar__links` if you add a fifth).

## Save a new field on pantry items

1. Add it in `buildPantryRecord()` in `src/services/pantryService.js`.
2. Add an input for it in `src/components/PantryItemFields.jsx` and a default in `emptyItem()` in `AddPantryItemModal.jsx`.
3. Show it in `PackageCard` in `src/components/PantryGroupModal.jsx`.

Older items simply won't have the field, so write display code that handles it being missing (`pkg.myField && …`).

## Ask the full version's server to do something new

1. Write the function in `functions/index.js` with `exports.myThing = onCall(async (request) => { … })`. Start it with `requireSignedIn(request)`.
2. Call it from a service: `await backend.callServer("myThing", data, { featureName: "My thing" })`.
3. If the hosted copy can't do it, add a flag to `features` in both backends and hide the button when it's false.
4. `firebase deploy --only functions:myThing`.

---

## Ideas for next versions

Collected during planning and building, roughly in order of usefulness:

- **USDA FoodData Central lookup**: a "Find nutrition facts" button for items added without a label (needs a free USDA API key and a small Cloud Function).
- **Live barcode scanning on iPhone**: a camera-based barcode reader library, since Safari has no built-in `BarcodeDetector` yet.
- **Synonyms for matching**: scallion = green onion, cilantro = coriander, etc.
- **Low-stock reminders**: mark staples you *do* track and add them to the shopping list when they run low.
- **Expiration dates** (skipped for now on purpose): could be estimated automatically by category so nothing has to be typed.
- **Scale a recipe** (×2, ×½), with Finished cooking subtracting the scaled amounts.
- **Household sharing**: two people sharing one pantry (needs a "household" collection and updated security rules).
- **Cooking history**: remember what you made and when.
