# 2. How it works

This is the big picture: how the pieces fit together and what happens when you use the app. Each section links to the files involved; [03-file-guide.md](03-file-guide.md) goes file by file.

**Contents**

1. [The five layers](#the-five-layers)
2. [React in five minutes](#react-in-five-minutes) (just the ideas this app uses)
3. [What happens when the app opens](#what-happens-when-the-app-opens)
4. [The backend layer](#the-backend-layer) (why one app can run on Firebase *or* claude.ai)
5. [How data is stored](#how-data-is-stored)
6. [Reading vs. changing data](#reading-vs-changing-data)
7. [Recipe matching, step by step](#recipe-matching-step-by-step)
8. ["Finished cooking": the subtraction math](#finished-cooking-the-subtraction-math)
9. [Scanning receipts and labels](#scanning-receipts-and-labels)
10. [Importing recipes](#importing-recipes)
11. [Pinterest](#pinterest)
12. [Security: who can see what](#security-who-can-see-what)

---

## The five layers

Think of the app as five layers. Each one only talks to the one next to it, which keeps every file small and focused.

```
┌──────────────────────────────────────────────────────────────┐
│ PAGES & COMPONENTS   src/pages, src/components               │  What you see and tap
│   PantryPage, RecipeDetailPage, ScanPage, RecipeCard, ...    │
├──────────────────────────────────────────────────────────────┤
│ CONTEXT              src/context                             │  Data every page can read
│   useAuth() who's signed in · useData() all your data ·      │
│   useConfirm()/useToast() pop-ups                            │
├──────────────────────────────────────────────────────────────┤
│ SERVICES             src/services                            │  Every action that SAVES something
│   addPantryItem, applyCookingChanges, scanReceipt, ...       │
├──────────────────────────────────────────────────────────────┤
│ LIB (pure logic)     src/lib                                 │  Thinking, no saving, no screen
│   normalizeName, matchRecipe, convertQuantity, ...           │  (covered by npm test)
├──────────────────────────────────────────────────────────────┤
│ BACKEND              src/backend/firebase OR src/backend/hosted │  The only code that talks to a
│   add(), update(), watchCollection(), aiExtract(), ...       │  database, sign-in or the AI
└──────────────────────────────────────────────────────────────┘
```

A rule of thumb for finding code:

- **Something looks wrong on screen** → a page or component.
- **A number or match is wrong** → `src/lib`.
- **Something isn't saved correctly** → `src/services`.
- **Sign-in, loading or the database misbehaves** → `src/backend`.

---

## React in five minutes

You'll see these ideas in almost every file.

**Components are functions that return what to draw.** The markup that looks like HTML inside JavaScript is called **JSX**:

```jsx
function Greeting({ name }) {
  return <p className="muted">Hello, {name}!</p>;
}
// used elsewhere as:  <Greeting name="Daniel" />
```

- `{ name }` are the component's **props**: values passed in by whoever uses it.
- `{name}` inside the JSX means "insert this value here".
- JSX says `className` where HTML says `class`.

**State is a component's memory.** When state changes, React redraws the component:

```jsx
const [search, setSearch] = useState("");          // starts empty
<input value={search} onChange={(e) => setSearch(e.target.value)} />
```

Every keystroke calls `setSearch`, React redraws, and the pantry list filters itself. You never change the screen directly; you change state and React updates the screen to match.

**Effects run code after drawing**: subscribing to data, starting timers. They return a clean-up function:

```jsx
useEffect(() => {
  const stop = backend.watchCollection(uid, "pantry", setItems);
  return stop;          // runs when the component goes away
}, [uid]);              // re-run only if uid changes
```

**Context shares data with every page** without passing props through every level. `AuthContext` provides who's signed in; any component can call `useAuth()` to read it.

**Conditional drawing** uses `&&` and `? :`:

```jsx
{error && <p className="error-text">{error}</p>}          // only if there is an error
{recipe.imageUrl ? <img src={recipe.imageUrl} /> : <span>📖</span>}
```

**Lists** use `.map()`, and each item needs a unique `key`:

```jsx
{groups.map((group) => <li key={group.key}>{group.name}</li>)}
```

---

## What happens when the app opens

Follow one visit from start to finish:

1. **`index.html`** loads **`src/main.jsx`**.
2. `main.jsx` picks a **router** (real web addresses for Firebase, in-memory pages for the hosted copy) and draws `<App />`.
3. **`App.jsx`** checks `backend.isConfigured`. No Firebase settings → the "Almost there" setup screen.
4. `<AuthProvider>` (`context/AuthContext.jsx`) calls `backend.watchUser(...)`. Until it answers, you see "Loading…".
5. Nobody signed in → `LoginPage`. Signed in → `<DataProvider>` starts.
6. **`context/DataContext.jsx`** subscribes to your five collections (pantry, recipes, staples, shoppingList, pinterestPins) and your profile. Each subscription calls back with the full list now, and again whenever anything changes, on this device or another.
7. Every time data arrives, DataContext works out:
   - `pantryGroups`: packages grouped by name (`lib/pantryGroups.js`)
   - `recipes`: your recipes + Pinterest pins in one shape (`lib/recipes.js`), each with a `match` result (`lib/matching.js`)
8. The **router** shows the page for the current address (`/pantry` by default). Pages call `useData()` and draw.
9. If data takes over 10 seconds, `ConnectionNotice` shows "Still connecting…"; if loading fails, it shows an error instead of an empty pantry.

Because everything flows from DataContext, **you never refresh anything by hand**. Save a change → the backend's subscription fires → DataContext recalculates → every page on screen redraws with the new numbers.

---

## The backend layer

All database, sign-in and AI code lives in `src/backend/`, behind one object with the same functions in both versions:

```js
import backend from "@backend";

await backend.add(uid, "pantry", record);             // save something
backend.watchCollection(uid, "pantry", onItems);       // live list
await backend.aiExtract("receipt", { image });         // ask the AI
```

`@backend` isn't a real folder name. It's a shortcut defined in **`vite.config.js`**:

```js
const backendFolder = mode === "hosted" ? "hosted" : "firebase";
alias: { "@backend": `./src/backend/${backendFolder}/index.js` }
```

- `npm run dev` / `npm run build` → `@backend` means **`src/backend/firebase/index.js`**
- `npm run build:hosted` → `@backend` means **`src/backend/hosted/index.js`**

Each backend also lists the **features** it supports:

```js
features: { googleSignIn, pinterest, barcodeLookup, recipeUrlImport, aiScan }
```

Pages check these to hide what isn't available. For example, the Settings page only shows the Pinterest section when `backend.features.pinterest` is true. The full list of backend functions is in [`src/backend/README.md`](../src/backend/README.md).

**Why build it this way?** Without it, Firebase calls would be scattered through 20 files, and the hosted copy would have to be a separate app that drifts out of sync. With it, the hosted copy *is* the real app, just plugged into different storage.

---

## How data is stored

Each person's data is five lists ("collections") plus a profile.

| Collection | One entry is… | Example fields |
|---|---|---|
| `pantry` | one **package** of food | `name: "Chicken breast"`, `ingredientKey: "chicken breast"`, `quantity: 2`, `unit: "lb"`, `category`, `productName`, `brand`, `barcode`, `nutrition: { calories, protein, … }`, `addedAt` |
| `recipes` | a recipe you added | `title`, `servings`, `ingredients: [{ quantity, unit, name }]`, `instructions`, `notes`, `sourceUrl`, `imageUrl` |
| `staples` | an "always have" ingredient | `name: "Olive oil"`, `ingredientKey: "olive oil"` (id: `olive-oil`) |
| `shoppingList` | a list item | `name`, `ingredientKey`, `quantity`, `unit`, `category`, `checked` |
| `pinterestPins` | a copy of one pin (written by the server) | `title`, `imageUrl`, `link`, `boardName`, `readable`, `ingredientLines` |
| *profile* | settings | `pinterestConnected`, `pinterestUsername`, `pinterestLastSyncedAt` |

**Where:**

- Firebase: `users/{your id}/{collection}/{entry id}`, and the profile is `users/{your id}` itself.
- Hosted copy: `data/users/{your id}/kitchen/{collection}/{entry id}`, profile at `data/users/{your id}/profile`.

**Three conventions worth knowing:**

1. **Packages, not totals.** Buying chicken twice makes two entries. The Pantry page combines them on screen ("Chicken breast · 2 packages · 4.1 lb"). This keeps each package's own product details and nutrition, and lets cooking use up the oldest package first.
2. **`ingredientKey`** is the name run through `normalizeName()`: lowercase, no punctuation, singular. "Chicken Breasts!" → `chicken breast`. It's how the pantry, recipes, staples and shopping list recognize the same food.
3. **Dates are numbers**: milliseconds since 1970, from `Date.now()`. Both databases store them the same way, and they're easy to sort.

Example data from "Try a sample kitchen" carries `sample: true`, which is how **Remove sample data** finds it.

---

## Reading vs. changing data

- **Reading** happens in one place: `DataContext`. Pages call `useData()`:

  ```js
  const { pantryGroups, recipes, shoppingList, uid } = useData();
  ```

- **Changing** always goes through a **service** function:

  ```js
  import { addPantryItem } from "../services/pantryService";
  await addPantryItem(uid, { name: "Milk", quantity: 1, unit: "gal" });
  ```

Pages never build database records themselves. The service does it (`buildPantryRecord()` sets the `ingredientKey`, guesses the category, cleans the nutrition numbers, stamps the date), so every way of adding food (typing, scanning, barcode, shopping list, sample kitchen) produces identical records.

Changes that touch several entries use `backend.writeMany(uid, operations)`:

```js
await backend.writeMany(uid, [
  { op: "update", collection: "pantry", id: "abc", data: { quantity: 1.5 } },
  { op: "delete", collection: "pantry", id: "def" },
]);
```

On Firebase this is one all-or-nothing **batch**. In the hosted copy it saves the changes a few at a time.

---

## Recipe matching, step by step

This is the heart of the app. It lives in `src/lib/matching.js` and runs for every recipe whenever your data changes.

**Step 1: Clean every name** with `normalizeName()` (`lib/text.js`):

| Written as | Key |
|---|---|
| "2 Boneless Skinless Chicken Breasts" (recipe) | `boneless skinless chicken breast` (after the parser removes "2") |
| "Chicken breast" (pantry) | `chicken breast` |
| "EGGS!" | `egg` |

**Step 2: For each ingredient, decide one of three states:**

```
is it on the "always have" list?   → "staple"   (grey •, never missing, never subtracted)
else is it in the pantry?           → "have"     (green ✓, shows how much you have)
else                                → "missing"  (red ✗)
```

**Step 3: "Is it in the pantry?"** uses `ingredientKeysMatch(a, b)`:

1. Same key → match.
2. Otherwise, the shorter key must appear inside the longer one **as whole words** (spaces are added around both so `salt` doesn't match `unsalted`).
3. Then the **extra words** are checked against `FOOD_CHANGING_WORDS`. If any extra word changes the food, it's not a match:

| Pantry | Recipe | Extra words | Result |
|---|---|---|---|
| chicken breast | boneless skinless chicken breast | boneless, skinless | ✅ match |
| butter | unsalted butter | unsalted | ✅ match |
| butter | peanut butter | **peanut** | ❌ different food |
| garlic | garlic powder | **powder** | ❌ different food |
| chicken | chicken broth | **broth** | ❌ different food |

When several pantry items match, the most specific (longest name) wins.

**Step 4: The recipe's status:**

- No ingredients known (an unreadable Pinterest blog) → `unreadable` → greyed-out card
- Nothing missing → `ready` → green "Ready to cook"
- Otherwise → `missing` → red "Missing 2: soy sauce, parmesan"

**Step 5: Sorting** (`sortByMatch`): ready first, then fewest missing, unreadable last, ties A–Z.

Test it any time with `npm test`; `tests/logic.test.js` has the examples above.

---

## "Finished cooking": the subtraction math

`components/FinishCookingModal.jsx` shows each recipe ingredient that's in your pantry with three choices: **Used some** (an amount), **Used it all**, **Didn't use**.

The amount is filled in for you by converting the recipe's amount into the pantry's unit:

```
recipe: 8 oz chicken     pantry measured in lb     →  8 oz = 0.5 lb  → suggests 0.5
recipe: 2 cups rice      pantry measured in lb     →  can't convert volume to weight → left blank
```

`convertQuantity()` in `lib/units.js` converts within a family: weights (g, kg, oz, lb) or volumes (tsp, tbsp, cup, fl oz, ml, l, pt, qt, gal). Counts, cans, bunches etc. only convert to themselves.

Then `applyCookingChanges()` in `services/pantryService.js` subtracts, **oldest package first**:

```
You have: Package A 1 lb (bought Monday), Package B 2 lb (bought Friday)
Used: 1.5 lb
→ Package A: 1 lb ≤ 1.5 lb left to remove → delete A, 0.5 lb still to remove
→ Package B: 2 lb > 0.5 lb             → B becomes 1.5 lb
```

All the resulting deletes and updates are saved together with `writeMany`.

---

## Scanning receipts and labels

```
ScanPage                 scanService                backend.aiExtract             Claude
────────                 ───────────                ─────────────────             ──────
photo picked ──────────► shrinkImage (≤2000px JPEG)
                         + your pantry names ──────► Firebase: Cloud Function ───► reads photo,
                                                      aiExtract (API key on server)  answers JSON
                                                     Hosted: Claude via the page ─►
                         cleanReceiptResult() ◄───── JSON answer
review screen ◄───────── clean items
you fix / untick
"Add 4 to pantry" ─────► addPantryItems() ─► writeMany
```

Key points:

- **Long receipts can be several photos.** On the receipt screen you add sections one at a time (top, then the next part, up to 4), check the thumbnails, then tap **Read receipt**. Each section is shrunk on its own, so the text stays readable, and all of them go to the AI in one request with a note that they're one receipt in order, so an item that shows up in two overlapping photos is only listed once.

- **Shrinking first** (`lib/images.js`): phone photos are 4000+ pixels. The AI reads receipts fine at 2000, and smaller photos upload faster and cost less.
- **Your pantry names are sent along** ("Chicken breast", "Eggs"…) so the AI reuses them. New packages then group with what you already have instead of creating "Chicken breasts" beside "Chicken breast".
- **The instructions** (what to return, which units and categories are allowed, to skip tax and totals, to mark non-food) are in **`functions/aiPrompts.json`**, shared by both versions.
- **Cleanup** (`lib/aiResults.js`): AI answers are usually right but never guaranteed. Every value is checked: numbers become numbers, "lbs" becomes `lb`, "1 dozen" becomes 12 count, unknown categories are replaced by a guess, and non-food items start unticked.
- **Nothing is saved until you press "Add … to pantry".** A misread receipt never puts wrong data in your pantry without you seeing it first.

### How the app learns receipt abbreviations

Receipts are full of store shorthand ("GV CHKN BRST 2LB"). The app gets better at them in two hidden ways, with no menu for anyone to manage:

1. **The starter list**: `src/data/receiptStarterList.json`, built into the app for everyone. `codes` are common shorthand ("GV = Great Value", "BNLS = boneless"); `items` are whole receipt lines whose meaning is known for sure.
2. **Each person's own fixes**: the AI returns each line as printed (`receiptText`). If you change an item's name or category on the review screen before saving, `findCorrections()` notices and `saveCorrections()` stores "this line means this item" in your `receiptCorrections` collection.

On every later receipt scan (`lib/receiptCorrections.js`):

- **Before**: the starter codes and all known lines are sent to the AI as hints ("Known receipt codes: GV CHKN BRST 2LB = Chicken breast").
- **After**: any line that exactly matches a known line gets the remembered name and category, whatever the AI guessed, and shows a green **Remembered** tag on the review screen.

Your own fixes win over the starter list. Only items you actually changed count as fixes, and unticked items or rows you added by hand are ignored.

**Growing the starter list (app owner only).** Signed in as the owner (claude.ai page owner in the hosted copy; an email in `OWNER_EMAILS` in `src/appConfig.js` for Firebase), the review screen has a **Save fixes only** button that remembers your fixes without adding food, which is perfect for old receipts. Settings then shows **Receipt starter list → Copy for the starter list**, and you paste that into the `items` list in the starter file. Steps: [06-making-changes.md](06-making-changes.md#grow-the-receipt-starter-list).

**Label scans** work the same way but return one item, with the Nutrition Facts panel copied into `nutrition` (per serving). The prompt tells the AI to leave a fact blank rather than guess.

**Barcode lookup** (full version) doesn't use AI. `services/barcodeService.js` asks Open Food Facts, a free public database, for the barcode number and fills in the form. On Android Chrome you can photograph the barcode (the browser's `BarcodeDetector` reads it); on iPhone you type the digits.

---

## Importing recipes

On **Add a recipe**, the **Import** box offers:

- **Paste a recipe** (both versions): any text (a cookbook page you typed, a note, a copied web page). The AI returns title, servings, ingredients (amount / unit / simple name) and numbered steps, which fill the form for you to check and save. Prompt: `recipeText` in `aiPrompts.json`.
- **From a link** (full version): the `importRecipeFromUrl` Cloud Function downloads the page and reads the hidden recipe data most food blogs include for Google (schema.org "Recipe" JSON-LD). It returns ingredient lines, steps, servings and the photo. The link is saved as `sourceUrl`, so the recipe page always offers "Original recipe on …" (the blogger still gets the visit).

There's also **Paste a list instead** in the ingredients box, which needs no AI: `lib/ingredientParser.js` splits lines like `1½ Tbsp. olive oil` into 1.5 / tbsp / olive oil.

---

## Pinterest

Full version only. Pinterest requires a server step because the **App Secret** must never be in website code.

```
1. Settings → Connect Pinterest
2. getPinterestAuthUrl (server) makes a Pinterest approval link with a random "state" code
3. You approve on pinterest.com → Pinterest sends you back to /pinterest/callback?code=…&state=…
4. connectPinterest (server) checks the state code, trades the code for login tokens,
   stores them in pinterestTokens/{you} (website can't read that collection)
5. Sync my pins → syncPinterestPins (server):
     a. lists your boards and every pin on them
     b. for pins whose blog hasn't been read yet (40 per sync), downloads the page and
        reads its recipe data (functions/recipeReader.js)
     c. saves each pin to users/{you}/pinterestPins with readable: true/false + ingredient lines
6. The Recipes page shows pins like any recipe. Unreadable ones are greyed out with
   "Recipe on blog — tap to view" and a "Type the ingredients in" button.
```

---

## Security: who can see what

**Full version:** `firestore.rules` runs on Google's servers and can't be bypassed by website code:

- A signed-in person can read and write `users/{their own id}` and everything inside it, nothing else.
- `pinterestTokens`, `pinterestStates` and `aiUsage` have no rules, so **no website user** can touch them; only Cloud Functions (which have admin access) can.

**Secrets** (the Anthropic API key, the Pinterest App Secret) live in Google Secret Manager and are only given to the functions that need them. They never appear in the website or in GitHub.

**Server safety checks** in `functions/index.js`:

- Every function refuses callers who aren't signed in.
- AI scanning is limited to `AI_DAILY_LIMIT` (60) uses per person per day, protecting your Anthropic bill.
- Recipe import only visits normal public `https://` addresses, so nobody can use your server to reach private network addresses (a trick called SSRF).
- The Pinterest flow checks the one-time `state` code and only redirects to addresses you listed.

**Hosted copy:** everything is saved under `data/users/{your claude.ai id}/`, which the platform keeps private to you; not even the page's owner can read another person's subtree.
