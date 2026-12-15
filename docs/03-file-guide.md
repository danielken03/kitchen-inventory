# 3. File-by-file guide

Every file in the project, grouped by layer, with what it does and its key functions. Read [02-how-it-works.md](02-how-it-works.md) first for the big picture.

**Suggested reading order** (follows one trip through the app: load data → match recipes → cook → pantry updates):

1. `src/App.jsx`
2. `src/context/DataContext.jsx`
3. `src/lib/text.js` → `normalizeName`
4. `src/lib/matching.js`
5. `src/components/RecipeCard.jsx`
6. `src/pages/RecipeDetailPage.jsx`
7. `src/components/FinishCookingModal.jsx`
8. `src/services/pantryService.js` → `applyCookingChanges`
9. `src/backend/firebase/index.js` → `writeMany`

---

## Project root

| File | What it is |
|---|---|
| `index.html` | The single HTML page. React fills in `<div id="root">`. Also loads the two fonts. |
| `package.json` | Lists the libraries (react, react-router-dom, firebase, vite) and the `npm run …` commands. |
| `vite.config.js` | Build settings. Its main job: point `@backend` at `src/backend/firebase` or `src/backend/hosted` depending on the build mode, and put the builds in `dist/` or `dist-hosted/`. |
| `firebase.json` | Tells the Firebase CLI: the website is in `dist/`, rules are in `firestore.rules`, functions are in `functions/`. The `rewrites` line sends every address to `index.html` so addresses like `/recipes/new` work when typed directly. |
| `firestore.rules` | Database security rules (see [How it works → Security](02-how-it-works.md#security-who-can-see-what)). Upload with `firebase deploy --only firestore:rules`. |
| `.env.example` | Template for your Firebase settings. Copy it to `.env.local`. Names must start with `VITE_` for the website to see them. |
| `.gitignore` | Files Git should never upload: `node_modules`, builds, `.env.local`, secrets. |

---

## `src/`: entry points and settings

### `main.jsx`
The very first code that runs. Chooses `BrowserRouter` (real web addresses) or `MemoryRouter` (the hosted copy, which can't change its address) based on `backend.routerType`, then draws `<App />`. Also imports `styles.css` once for the whole app.

### `App.jsx`
The top-level decision maker:
- `App`: setup screen if `backend.isConfigured` is false, otherwise wraps everything in `AuthProvider` + `FeedbackProvider`.
- `SignedInApp`: "Loading…" → `LoginPage` → or the real app: `DataProvider`, `NavBar`, `ConnectionNotice`, and the `<Routes>` table that maps each address to a page.

| Address | Page |
|---|---|
| `/pantry` | `PantryPage` |
| `/scan/receipt`, `/scan/label` | `ScanPage` |
| `/recipes` | `RecipesPage` |
| `/recipes/new`, `/recipes/manual/:id/edit` | `RecipeFormPage` |
| `/recipes/:source/:id` | `RecipeDetailPage` (`source` is `manual` or `pinterest`) |
| `/shopping` | `ShoppingListPage` |
| `/settings` | `SettingsPage` |
| `/pinterest/callback` | `PinterestCallbackPage` (Firebase only) |

`:id` in an address is a placeholder; the page reads it with `useParams()`.

### `appConfig.js`
Easy-to-edit settings: `APP_NAME` and `SUGGESTED_STAPLES` (the "Quick add" buttons in Settings).

### `styles.css`
All styling, in sections:
1. **Color and font tokens** (`--color-primary`, `--font-heading`…) and their **dark-mode** values. Change a color here and it changes everywhere.
2. Page layout and the navigation bar (bottom bar on phones, top bar from 768px wide).
3. Reusable pieces: `.button`, `.card`, `.field`, `.modal`, `.badge`, `.tabs`…
4. Page-specific styles: pantry rows, recipe cards, ingredient list, shopping rows…
5. Bigger screens (`@media (min-width: 768px)`).
6. Version 0.2 additions: chooser, scan review, toasts, import panel.

Class names follow `block__part--variation`: `.recipe-card`, `.recipe-card__title`, `.recipe-card--unreadable`.

---

## `src/backend/`: the only code that talks to the outside world

See [`src/backend/README.md`](../src/backend/README.md) for the full list of functions both backends provide.

### `firebase/index.js`
- Starts Firebase from `.env.local` values (`initializeApp`, `getAuth`, `getFirestore`, `getFunctions`).
- `watchUser`: Firebase's `onAuthStateChanged`, turned into a simple `{ uid, displayName, email, photoURL }`. Also saves your name/email to your profile.
- `watchCollection` / `watchProfile`: Firestore `onSnapshot` live listeners.
- `add` / `set` / `update` / `remove`: single-entry writes (`setDoc`, `updateDoc`, `deleteDoc`).
- `writeMany`: Firestore `writeBatch`, in chunks of 450 (the limit is 500).
- `aiExtract`: converts the photo to base64 and calls the `aiExtract` Cloud Function.
- `callServer(name, data)`: calls any other Cloud Function (Pinterest, recipe import).
- `friendlyServerError`: turns "function not found" into "isn't set up on the server yet".

### `hosted/index.js`
The same functions using claude.ai page tools:
- `useTool(name)` → `window.claude.use("db" | "user" | "sample")`, remembered after the first call.
- `watchUser`: your claude.ai id and name from the `user` tool.
- Data paths: `kitchenCollection(db, uid, name)` → `data/users/{uid}/kitchen/{name}`.
- `writeMany`: no batches here, so saves 4 at a time.
- `aiExtract`: builds the prompt from `functions/aiPrompts.json` and calls `sample.json(prompt, { images })`. `aiErrorMessage` turns error codes into plain sentences.
- `features`: Pinterest, barcode lookup and link import are off (a hosted page can't reach other websites).

---

## `src/context/`: data every page can read

### `AuthContext.jsx`
`AuthProvider` subscribes to `backend.watchUser` once. `useAuth()` returns `{ user, loading, signIn, signOut }`.

### `DataContext.jsx`
The app's memory of your data.
- `useLiveCollection(uid, name)`: subscribes to one collection; returns `{ items, loaded, error }`.
- `DataProvider`: subscribes to all five collections + profile, starts a 10-second "slow connection" timer, then (inside `useMemo`, so it only recalculates when data changes) builds:
  - `pantryGroups` via `groupPantryItems`
  - `recipes`: manual recipes + pins in one shape, each with `.match` from `matchRecipe`
  - `stapleKeys`, `shoppingList`, `profile`, `rawCollections`, `loading`, `slow`, `loadError`
- `useData()`: how pages read all of that.

### `FeedbackContext.jsx`
App-drawn replacements for the browser's `confirm()` and `alert()` (which look different on every phone and are blocked on claude.ai).
- `useConfirm()` → `await confirm({ title, message, confirmLabel, danger })` resolves `true` or `false`.
- `useToast()` → `toast("Saved")` or `toast("Failed", { error: true })` shows a message at the bottom for a few seconds.

---

## `src/lib/`: pure logic (no screen, no saving)

These files only take values in and give answers back, which makes them easy to test (`tests/logic.test.js`).

| File | Key functions | What they do |
|---|---|---|
| `text.js` | `normalizeName`, `singularize`, `capitalize`, `formatShortDate`, `timestampToMillis` | Matching keys ("Chicken Breasts!" → `chicken breast`), simple English singulars, date display. |
| `units.js` | `UNIT_OPTIONS`, `lookupUnit`, `convertQuantity`, `formatQuantity`, `totalByUnit`, `formatTotals` | The unit list for dropdowns; recognizing "Tbsp." / "tablespoons" / "T"; converting within weight or volume; adding packages into totals ("1 lb + 16 oz" → "2 lb"). |
| `ingredientParser.js` | `parseIngredientLine`, `parseIngredientLines` | "2 1/2 cups flour, sifted" → `{ quantity: 2.5, unit: "cup", name: "flour" }`. Handles ½-style fractions, ranges ("2-3"), parentheses ("(14 oz)"), and drops prep words (chopped, minced…). |
| `categories.js` | `CATEGORIES`, `CATEGORY_ICONS`, `guessCategory`, `groupByCategory` | Store sections in display order; guessing a section from keywords (order matters: "garlic powder" is checked as a spice before "garlic" as produce). |
| `pantryGroups.js` | `groupPantryItems` | Combines packages with the same key into one group with `packages` (oldest first), `totals` and `totalText`. |
| `matching.js` | `FOOD_CHANGING_WORDS`, `ingredientKeysMatch`, `findPantryGroup`, `isStaple`, `matchRecipe`, `sortByMatch` | Recipe matching ([explained here](02-how-it-works.md#recipe-matching-step-by-step)). |
| `recipes.js` | `manualRecipeToCommon`, `pinToCommon`, `ingredientToText`, `siteNameFromLink` | Puts your recipes and Pinterest pins into one shape so every page treats them alike. |
| `nutrition.js` | `NUTRITION_FIELDS`, `emptyNutrition`, `cleanNutrition`, `nutritionToForm` | The one list of nutrition facts used by forms, details, scanning and barcode lookup. |
| `aiResults.js` | `cleanScannedItem`, `cleanReceiptResult`, `cleanLabelResult`, `cleanRecipeResult` | Makes AI answers safe to use (numbers, known units and categories, dozen → 12, non-food unticked). |
| `images.js` | `shrinkImage`, `blobToBase64` | Resizes photos on a canvas before upload; converts to base64 for the server. |
| `ids.js` | `newId`, `idFromText` | New entry ids (time + random), and readable ids from names ("Olive oil" → `olive-oil`). |
| `iconPaths.js` | `ICON_PATHS` | The outline drawings used by `components/Icon.jsx` (from Tabler Icons, MIT license). |
| `receiptCorrections.js` | `normalizeReceiptText`, `buildCorrectionMap`, `buildKnownCodes`, `applyCorrections`, `findCorrections` | How the app learns receipt lines ([explained here](02-how-it-works.md#how-the-app-learns-receipt-abbreviations)). |
| `sampleKitchen.js` | `SAMPLE_PANTRY`, `SAMPLE_RECIPES`, `SAMPLE_STAPLES`, `SAMPLE_SHOPPING` | The example data for "Try a sample kitchen". |

---

## `src/services/`: everything that saves

Each function takes `uid` (your user id) first and returns once the change is saved.

| File | Functions | Notes |
|---|---|---|
| `pantryService.js` | `buildPantryRecord`, `addPantryItem`, `addPantryItems`, `updatePantryQuantity`, `removePantryItem`, `removePantryGroup`, `editPantryGroup`, `applyCookingChanges` | `buildPantryRecord` is the single place a pantry record is shaped. `applyCookingChanges` is the [subtraction math](02-how-it-works.md#finished-cooking-the-subtraction-math). |
| `recipeService.js` | `addRecipe`, `updateRecipe`, `deleteRecipe`, `readRecipeText`, `importRecipeFromUrl` | The last two fill the form; they don't save by themselves. |
| `shoppingService.js` | `addShoppingItem`, `addIngredientsToList`, `toggleShoppingItem`, `changeShoppingQuantity`, `deleteShoppingItem`, `clearCheckedItems`, `moveCheckedToPantry` | `addIngredientsToList` skips anything already on the list. |
| `stapleService.js` | `addStaple`, `removeStaple` | Staple ids come from the name, so adding "Salt" twice doesn't duplicate it. |
| `scanService.js` | `scanReceipt`, `scanLabel` | Shrink photo → `backend.aiExtract` → `aiResults` cleanup. |
| `barcodeService.js` | `lookupBarcode`, `readBarcodeFromPhoto`, `canReadBarcodePhotos` | Open Food Facts lookup; maps their fields onto our form (per-serving nutrition when available, sodium g → mg). |
| `correctionService.js` | `saveCorrections`, `correctionsAsStarterItems` | Saves your receipt fixes; formats them for the starter list. |
| `accountService.js` | `loadSampleKitchen`, `removeSampleData`, `clearAllData`, `countSampleItems` | Settings → Your data. |
| `pinterestService.js` | `startPinterestConnect`, `finishPinterestConnect`, `syncPinterestPins`, `disconnectPinterest`, `pinterestRedirectUri` | Thin wrappers around the Pinterest Cloud Functions. |

---

## `src/components/`: reusable pieces of screen

| File | What it draws |
|---|---|
| `Icon.jsx` | Draws one outline icon by name: `<Icon name="fridge" size={20} />`. Takes the color of the text around it. |
| `NavBar.jsx` | The four tabs (fridge, chef hat, cart, gear icons); red badge with the number of shopping items still to buy. `NavLink` marks the current tab. |
| `Modal.jsx` | A pop-up panel: slides up from the bottom on phones, centered dialog on desktop. Closes on Escape or tapping outside. |
| `ConnectionNotice.jsx` | "Still connecting…" or "couldn't be loaded" banner. |
| `UnitSelect.jsx` | The unit dropdown, built from `UNIT_OPTIONS`. |
| `PantryItemFields.jsx` | The fields for one grocery item (name, amount, unit, category, product details, nutrition). Used by the add form **and** each scan review row. Guesses the category as you type until you pick one. |
| `AddFoodChooser.jsx` | The "+ Add food" menu: Scan a receipt / Scan a product label / Look up a barcode / Type it in (options hide when the backend doesn't support them). |
| `AddPantryItemModal.jsx` | "Type it in" form. Clears after each save for quick entry. Includes `BarcodeLookup` (full version). Exports `emptyItem()` used by the scan page. |
| `PantryGroupModal.jsx` | Item details: each package with nutrition (`PackageCard`), used some / used all, `GroupEditor` for rename and category, remove all (with confirm). |
| `RecipeCard.jsx` | A recipe tile with the Ready / Missing / Recipe-on-blog badge (`MatchBadge`). |
| `FinishCookingModal.jsx` | The "What did you use?" checklist. `suggestedAmount()` converts the recipe amount into the pantry's unit. |

---

## `src/pages/`: one file per screen

| File | Highlights |
|---|---|
| `LoginPage.jsx` | Google button (Firebase) or "sign in to claude.ai" note (hosted). |
| `PantryPage.jsx` | Search, category sections, empty state with **Try a sample kitchen**, opens the chooser / add form / item details. |
| `ScanPage.jsx` | The three-step scan: `pick` → `reading` → `review`. Receipts can be up to 4 photos (`MAX_RECEIPT_PHOTOS`), added as sections with thumbnails before reading. Review rows can be edited, ticked or unticked; "+ Add an item it missed"; nothing saved until **Add N to pantry**. |
| `RecipesPage.jsx` | Tabs (What can I make? / My recipes / Pinterest), search, "Ready to cook only". |
| `RecipeDetailPage.jsx` | The red warning, ingredient checklist with ✓ ✗ •, Finished cooking, Add missing to list, Original recipe link, edit and delete (confirm). For unreadable pins: **Type the ingredients in**, which opens the form pre-filled with the pin's title and link. |
| `RecipeFormPage.jsx` | Add or edit. `RecipeFormPage` waits for the recipe to load, then `RecipeForm` holds the form state. `ImportPanel` fills the form from pasted text (AI) or a link (server). Also accepts a starting `draft` passed from another page. |
| `ShoppingListPage.jsx` | Sections by store area, check circles, − / + quantity, "In your cart", **Home from the store? Add to pantry**, Clear checked. |
| `SettingsPage.jsx` | Account, "Always have" staples with quick-add chips, `PinterestSection` (Firebase only), `DataSection` (load/remove sample, delete everything). |
| `PinterestCallbackPage.jsx` | Where Pinterest sends you back. Sends the one-time code to the server once (`useRef` flag), then goes to Settings. |

---

## `functions/`: server code (Firebase Cloud Functions)

| File | What it does |
|---|---|
| `index.js` | Defines the callable functions: `aiExtract`, `importRecipeFromUrl`, `getPinterestAuthUrl`, `connectPinterest`, `syncPinterestPins`, `disconnectPinterest`. Also: settings and secrets (`defineString`, `defineSecret`), `requireSignedIn`, `countAiUse` (daily AI limit, in a transaction), `isSafePublicUrl` (SSRF guard), Pinterest token storage and refresh. |
| `aiExtract.js` | Builds the Claude API request (system instructions + photo or text), sends it with your API key, and `parseJson` pulls the JSON out of the answer. `MODEL` sets which Claude model is used. |
| `aiPrompts.json` | The AI's instructions for `receipt`, `label` and `recipeText`, one line per array item. **Shared with the hosted copy.** |
| `recipeReader.js` | Downloads a recipe page and reads its schema.org Recipe JSON-LD: `readRecipeFromPage`, `extractRecipeFromHtml`, `findRecipeObject` (searches nested `@graph` data), `readInstructions`, `readServings`, `readImage`, `cleanText`. |
| `pinterest.js` | Pinterest API v5 helpers: `buildAuthorizeUrl`, `requestTokens`, `pinterestGet`, `getAllPages` (follows `bookmark` paging), `pickImageUrl`. |
| `.env.example` | Template for non-secret server settings (Pinterest App ID and redirect addresses). |
| `package.json` | Server libraries (`firebase-functions`, `firebase-admin`) and Node version 22. |

---

## `src/data/`

| File | What it is |
|---|---|
| `receiptStarterList.json` | The built-in receipt starter list: `codes` (shorthand hints for the AI) and `items` (known receipt lines). Shared by every user, never shown on screen. |

---

## `scripts/`, `tests/`, `hosted/`

| File | What it does |
|---|---|
| `scripts/build-hosted.mjs` | Runs `vite build --mode hosted`, then inlines the CSS and JavaScript into one file, `hosted/kitchen-inventory.html` (claude.ai pages can't load separate script files). See [05-hosted-copy.md](05-hosted-copy.md). |
| `tests/logic.test.js` | `npm test`. Checks names, parsing, units, categories, matching, AI cleanup and nutrition with known examples. |
| `hosted/kitchen-inventory.html` | The built hosted copy (generated; don't edit by hand). |
