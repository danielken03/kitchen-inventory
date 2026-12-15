# The backend layer

The rest of the app never talks to Firebase (or anything else) directly.
It imports **one object** from `@backend` and calls simple functions on it:

```js
import backend from "@backend";

backend.add(uid, "pantry", { name: "Milk", quantity: 1, unit: "gal" });
```

Which file `@backend` points to is chosen when the app is built
(see `vite.config.js`):

| Command | `@backend` is... | Used for |
|---|---|---|
| `npm run dev` / `npm run build` | `src/backend/firebase/index.js` | Your real app: Google sign-in, Firestore, Cloud Functions, Pinterest |
| `npm run build:hosted` | `src/backend/hosted/index.js` | The test copy that runs inside Claude (claude.ai), with no Firebase |

Both files export an object with exactly the same functions, so every
page, service and component works unchanged on either one.

## The functions every backend provides

```text
name                       "firebase" or "hosted"
isConfigured               false if settings are missing (shows a setup screen)
routerType                 "browser" (real URLs) or "memory" (no URL changes)
features                   which optional features this backend supports:
  .googleSignIn              show a "Sign in with Google" button
  .pinterest                 Pinterest connect/sync
  .barcodeLookup             look up a barcode number online
  .recipeUrlImport           import a recipe from a web link
  .aiScan                    receipt + product label scanning, recipe text import
  .camera                    photo buttons can open the camera (false: camera roll only)

watchUser(callback)        calls callback(user or null) now and whenever it changes
                           user = { uid, displayName, email, photoURL, isOwner }
signIn() / signOut()

watchCollection(uid, name, onItems, onError)   live list of one collection
watchProfile(uid, onProfile)                    live copy of the user's profile
saveProfile(uid, fields)                        merge fields into the profile

add(uid, collection, data)          -> new id
set(uid, collection, id, data)      replace one item (creates it if missing)
update(uid, collection, id, fields) change some fields of one item
remove(uid, collection, id)         delete one item
writeMany(uid, operations)          several changes at once:
                                     { op: "set" | "update" | "delete", collection, id, data }

aiExtract(kind, input)     ask the AI to read something:
                             kind "receipt"    input { images }     -> { items: [...] }  (1-4 photos of one receipt)
                             kind "label"      input { images }     -> { item }          (1 photo)
                             kind "recipeText" input { text }       -> { recipe }
callServer(name, data)     call a Cloud Function by name (Firebase only)
```

"Collections" are the user's lists: `pantry`, `recipes`, `staples`,
`shoppingList`, `pinterestPins`.
