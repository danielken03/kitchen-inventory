# Kitchen Inventory

Track what's in your kitchen, see which recipes you can make with it, and keep a shopping list that feeds straight back into your pantry.

Built with **React** (the website) and **Firebase** (sign-in, database and server code), with **Claude** reading receipts, product labels and recipes.

---

## What it does

| Area | Features |
|---|---|
| **Pantry** | Items grouped by store section · tap an item to see each package, its full product name and nutrition facts · "used some" / "used it all" · rename or re-categorize · search |
| **Adding food** | **Scan a receipt** (long receipts in up to 4 photos; AI reads every line, you review before saving, and it remembers your fixes for next time) · **scan a product label** (fills in size and Nutrition Facts) · **barcode lookup** (Open Food Facts) · type it in |
| **Recipes** | Your own recipes · **import** by pasting any recipe text (AI) or from a blog link · your **Pinterest** saves · "What can I make?" sorted by how many ingredients you have |
| **Matching** | Green "Ready to cook", red "Missing 2: …" badges · missing ingredients highlighted · "always have" staples never count as missing · knows "peanut butter" isn't "butter" |
| **Cooking** | "Finished cooking" checklist subtracts what you used, oldest package first, converting units (8 oz from a 2 lb pack) |
| **Shopping list** | Grouped by store section · add a recipe's missing ingredients in one tap · "Home from the store? Add to pantry" |
| **Settings** | "Always have" staples · Pinterest connect/sync · load or remove a sample kitchen · delete everything |
| **Everywhere** | Phone-first layout · dark mode · works on desktop too |

## Two versions, one codebase

| | **Full version (Firebase)** | **Hosted test copy (Claude)** |
|---|---|---|
| Runs on | Your Firebase project | A page on claude.ai |
| Sign-in | Google | Your claude.ai account |
| Database | Cloud Firestore | The page's built-in storage |
| AI scanning | Cloud Function + your Anthropic API key | Claude, through the page |
| Pinterest, barcode lookup, import from link | ✅ | ❌ (a hosted page can't reach other websites) |
| Build command | `npm run build` | `npm run build:hosted` |

The **only** code that differs is one folder, `src/backend/`. Everything else (every page, every rule, every style) is shared. So anything you test and tweak in the hosted copy works the same in the full version. [How that works →](docs/02-how-it-works.md#the-backend-layer)

## Quick start

```bash
npm install          # download the libraries (once)
npm run dev          # run the full version at http://localhost:5173
npm test             # run the automatic logic checks
npm run build:hosted # build the hosted copy into hosted/kitchen-inventory.html
```

The full version needs a Firebase project first. **Step-by-step setup: [docs/01-setup.md](docs/01-setup.md)** (about 20 minutes).

## The documentation

Read these in order if you want to understand everything:

1. **[Setup](docs/01-setup.md)**: tools, Firebase project, running it, putting it online, pushing to GitHub
2. **[How it works](docs/02-how-it-works.md)**: the big picture. How a page loads, where data lives, how recipes get matched, how scanning works, with the React ideas you need along the way
3. **[File-by-file guide](docs/03-file-guide.md)**: every file, what's in it and the key functions, in reading order
4. **[Server setup](docs/04-server-setup.md)**: Cloud Functions, the Anthropic API key for AI scanning, Pinterest, costs and limits
5. **[The hosted copy](docs/05-hosted-copy.md)**: how the claude.ai version is built, and how to update it
6. **[Making changes](docs/06-making-changes.md)**: step-by-step recipes for common tweaks (new category, new unit, colors, AI instructions, a new page…)

Every source file also starts with a comment block explaining what it does, and the trickier lines have comments of their own.

## Folder map

```
kitchen-inventory/
├── README.md                You are here
├── docs/                    The guides listed above
├── index.html               The one HTML page React draws into
├── vite.config.js           Build settings; picks the backend (Firebase or hosted)
├── package.json             Library list + the npm commands
├── firebase.json            Firebase hosting / rules / functions settings
├── firestore.rules          Database security: each person sees only their own data
├── .env.example             Template for your Firebase settings (copy to .env.local)
│
├── src/                     THE WEBSITE
│   ├── main.jsx             Starting point
│   ├── App.jsx              Sign-in check + which page goes with which address
│   ├── appConfig.js         App name + suggested staples (easy to edit)
│   ├── styles.css           All styling; colors are at the top
│   ├── backend/             THE ONLY PART THAT DIFFERS BETWEEN VERSIONS
│   │   ├── firebase/        Google sign-in, Firestore, Cloud Functions
│   │   └── hosted/          claude.ai sign-in, storage and Claude
│   ├── context/             Data shared with every page (who's signed in, your data, pop-ups)
│   ├── lib/                 Pure logic: matching, units, parsing, categories (tested)
│   ├── services/            Everything that saves changes
│   ├── components/          Reusable pieces of screen
│   └── pages/               One file per screen
│
├── functions/               SERVER CODE (Firebase Cloud Functions)
│   ├── index.js             The functions the website calls
│   ├── aiExtract.js         Sends photos / text to Claude
│   ├── aiPrompts.json       The AI's instructions (shared with the hosted copy)
│   ├── recipeReader.js      Reads recipes from blog pages
│   └── pinterest.js         Pinterest API helpers
│
├── scripts/build-hosted.mjs Packs the hosted copy into one HTML file
├── hosted/                  The built hosted copy
└── tests/logic.test.js      Automatic checks for the logic in src/lib
```

## Status

Version 0.2. Everything above is built and was clicked through end to end in a browser. Not yet tried against live services: your Firebase project, the Anthropic API from Cloud Functions, Pinterest and Open Food Facts, since those need your accounts. [docs/04-server-setup.md](docs/04-server-setup.md) walks through each one.

Ideas for later are collected at the end of [docs/06-making-changes.md](docs/06-making-changes.md#ideas-for-next-versions).
