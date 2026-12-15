# 4. Server setup (AI scanning, recipe import, Pinterest)

The website works on its own for typing in groceries and recipes, matching, cooking and the shopping list. These features need **Cloud Functions** (code that runs on Google's servers):

| Feature | Function | Needs |
|---|---|---|
| Scan a receipt / product label, paste-a-recipe import | `aiExtract` | An Anthropic API key |
| Import a recipe from a link | `importRecipeFromUrl` | Nothing extra |
| Pinterest | `getPinterestAuthUrl`, `connectPinterest`, `syncPinterestPins`, `disconnectPinterest` | A Pinterest developer app |

Barcode lookup needs none of this; the browser asks Open Food Facts directly.

## Step 1: Switch Firebase to the Blaze plan

Cloud Functions require Firebase's pay-as-you-go **Blaze** plan: Firebase Console → bottom-left **Upgrade**. It includes a large free monthly allowance (about 2 million function calls); a personal kitchen app won't come close. You do need to add a card.

**Recommended:** set a budget alert at Google Cloud Console → **Billing → Budgets & alerts** (e.g. $5/month), so you're emailed if anything ever costs money.

## Step 2: Install the server libraries

```bash
cd functions
npm install
cd ..
```

## Step 3: AI scanning (Anthropic API key)

1. Create an account at https://platform.claude.com, add a payment method, and create an **API key** (Settings → API keys). It starts with `sk-ant-`.
2. Store it in Google Secret Manager (never in a file):

   ```bash
   firebase functions:secrets:set ANTHROPIC_API_KEY
   ```

   Paste the key when asked.

3. Deploy the AI and recipe-import functions:

   ```bash
   firebase deploy --only functions:aiExtract,functions:importRecipeFromUrl
   ```

**Cost:** the app uses Claude Sonnet 5.5 ($2 per million input tokens, $10 per million output, as of November 2026). A receipt photo plus its answer is a few thousand tokens, so expect **a few cents per scan** (check real numbers in the Anthropic console's Usage page after your first scans). A product label or pasted recipe costs less.

**Limits:** each person can scan **60 times a day** (`AI_DAILY_LIMIT` in `functions/index.js`). You can also set a monthly spend limit in the Anthropic console.

**Changing the model:** `MODEL` at the top of `functions/aiExtract.js`. Haiku is cheaper and faster but reads messy receipts less reliably.

## Step 4: Pinterest

1. Create an app at https://developers.pinterest.com/apps/ and request access. Under the app's settings, add these **Redirect URIs**:
   - `http://localhost:5173/pinterest/callback`
   - `https://YOUR-PROJECT-ID.web.app/pinterest/callback`
2. In the `functions` folder, copy `.env.example` to **`.env`** and fill in:

   ```
   PINTEREST_APP_ID=1234567
   PINTEREST_REDIRECT_URIS=http://localhost:5173/pinterest/callback,https://YOUR-PROJECT-ID.web.app/pinterest/callback
   ```

3. Store the App Secret:

   ```bash
   firebase functions:secrets:set PINTEREST_APP_SECRET
   ```

4. Deploy everything:

   ```bash
   firebase deploy --only functions
   ```

5. In the app: **Settings → Connect Pinterest**, approve, then **Sync my pins**. Each sync reads up to 40 new blogs; tap again to continue.

While your Pinterest app is on **Trial** access, only your own Pinterest account can connect. For other people, apply for **Standard** access (Pinterest asks for a short demo video of the connect flow).

## Deploying, in short

| What changed | Command |
|---|---|
| Website code (`src/`) | `npm run build` then `firebase deploy --only hosting` |
| Security rules | `firebase deploy --only firestore:rules` |
| One function | `firebase deploy --only functions:aiExtract` |
| All functions | `firebase deploy --only functions` (needs both secrets set) |
| Everything | `npm run build` then `firebase deploy` |

> Firebase refuses to deploy a function whose secret isn't set. That's why Step 3 deploys only the two functions that don't need Pinterest.

## When something goes wrong

```bash
firebase functions:log
```

shows the server's messages. Common ones:

| Message | Meaning |
|---|---|
| "AI scanning isn't set up on the server yet" (in the app) | `aiExtract` isn't deployed, or the secret is missing. |
| `Claude API error: 401` (in the log) | The API key is wrong or was revoked. Set it again with `functions:secrets:set`, then redeploy `aiExtract`. |
| "You've reached today's limit…" | The daily limit. Raise `AI_DAILY_LIMIT` if you need to. |
| "Couldn't find a recipe on that page" | The site blocks automated reading or doesn't include recipe data. Use **Paste a recipe** instead. |
| `Pinterest token request failed` | Wrong App Secret, or the redirect address isn't listed in the Pinterest app settings. |
