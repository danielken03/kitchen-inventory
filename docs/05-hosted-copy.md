# 5. The hosted copy (on claude.ai)

The hosted copy is the same app, built with a different backend, published as a page on claude.ai. It lets you use and test the app from any phone or browser where you're signed in to Claude, with no Firebase project and no computer.

## What works there

| Works | Doesn't (needs the full version) |
|---|---|
| Pantry, item details, rename, used some / all | Pinterest (needs a server and Pinterest's approval) |
| Scan a receipt, scan a product label (Claude reads the photo) | Barcode lookup (can't reach Open Food Facts) |
| Recipes, matching, Finished cooking | Import a recipe from a link (can't download other sites) |
| Paste-a-recipe import (Claude reads it) | Google sign-in (you're signed in through claude.ai instead) |
| Shopping list, staples, sample kitchen, delete everything | |

The missing features are switched off by `features` in `src/backend/hosted/index.js`, so their buttons simply don't appear.

**Your data there is separate from the Firebase version.** It's saved with the page, privately under your claude.ai account. Nothing moves between the two automatically.

**The first time you scan**, Claude asks for permission for the page to send photos to Claude. If you say no, scanning shows a message pointing to the page's Permissions menu.

## How it's built

```bash
npm run build:hosted
```

This runs `scripts/build-hosted.mjs`, which:

1. Runs `vite build --mode hosted`. In this mode `vite.config.js` points `@backend` at `src/backend/hosted/index.js`, so Firebase isn't included at all.
2. Reads the built JavaScript and CSS and puts them **inside** one HTML file: `hosted/kitchen-inventory.html`. Pages on claude.ai can't load separate script files, so everything must be in one file. (Fonts still load from Google Fonts, which is allowed.)
3. Writes it as one complete HTML page, ready to publish on claude.ai.

## How the hosted backend works

`src/backend/hosted/index.js` uses three tools a claude.ai page can request:

| Tool | Used for | Replaces |
|---|---|---|
| `claude.use("user")` | Your private id and name | Google sign-in |
| `claude.use("db")` | A small document database kept with the page | Firestore |
| `claude.use("sample")` | Asking Claude, with photos attached | The `aiExtract` Cloud Function |

The database is organized like Firestore (collections of documents), so the code is very similar:

```js
db.doc(`data/users/${uid}/kitchen`).collection("pantry").doc(id).set(record);
```

Anything under `data/users/{your id}/` is private to you; nobody else who opens the page can see it.

The AI prompts come from the same `functions/aiPrompts.json` the Firebase server uses, and the answers go through the same cleanup in `src/lib/aiResults.js`. If scanning works well in the hosted copy, it will behave the same in the full version.

## Updating it

When we change the app together in Claude, I rebuild and republish the same page, and the link stays the same. If you change code on your computer and want the hosted copy updated, share the changed files (or the whole zip) in a Claude conversation and ask for a republish.
