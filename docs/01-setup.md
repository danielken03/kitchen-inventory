# 1. Setup

This gets the **full (Firebase) version** running on your computer, then online so you can use it on your phone. Plan on about 20 minutes. AI scanning and Pinterest are set up separately in [04-server-setup.md](04-server-setup.md); the app works without them.

## Step 1: Install the tools

| Tool | What it's for | Get it |
|---|---|---|
| **Node.js** (the LTS version) | Runs the build tools and the `npm` commands | https://nodejs.org |
| **VS Code** | The code editor | https://code.visualstudio.com |
| **Firebase CLI** | Talks to your Firebase project from the terminal | In a terminal: `npm install -g firebase-tools` |
| **Git** (optional) | Version history and GitHub | https://git-scm.com (Macs usually have it already) |

Check they work. In a terminal:

```bash
node -v        # should print v20 or newer
firebase --version
```

## Step 2: Open the project

1. Unzip `kitchen-inventory.zip`.
2. In VS Code: **File → Open Folder…** and pick the `kitchen-inventory` folder.
3. Open the built-in terminal: **Terminal → New Terminal**. It opens already inside the project folder.
4. Download the libraries the app uses:

   ```bash
   npm install
   ```

   This creates a `node_modules` folder (thousands of files; never edit or upload it).

5. Optional but worth it: run the logic checks.

   ```bash
   npm test
   ```

   You should see `# pass 9` and `# fail 0`.

## Step 3: Create a Firebase project

1. Go to https://console.firebase.google.com and click **Create a project**. Name it anything ("kitchen-inventory" is fine). You can turn Google Analytics off.
2. On the project's home page, click the **`</>`** (Web) icon to add a web app. Give it a nickname. Leave "Firebase Hosting" unticked for now.
3. Firebase shows a block of code with `apiKey`, `authDomain`, `projectId`… Keep that page open.

## Step 4: Give the app your Firebase settings

1. In VS Code, right-click `.env.example` → **Copy**, then paste, and rename the copy to **`.env.local`**.
2. Fill in each value from the Firebase page:

   ```
   VITE_FIREBASE_API_KEY=AIzaSy...
   VITE_FIREBASE_AUTH_DOMAIN=kitchen-inventory-1234.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=kitchen-inventory-1234
   ...
   ```

> **Are these secret?** No. These values identify your project; they're sent to every visitor's browser anyway. What protects your data is `firestore.rules` (Step 5). `.env.local` is still kept out of GitHub (it's listed in `.gitignore`) so you can change projects without editing code.

## Step 5: Turn on sign-in and the database

In the Firebase Console:

1. **Build → Authentication → Get started → Google → Enable → Save.**
2. **Build → Firestore Database → Create database.** Pick a location near you (`nam5 (United States)` is a good choice for Tennessee) and start in **production mode**.

Then in the VS Code terminal, connect the project folder to your Firebase project and upload the security rules:

```bash
firebase login
firebase use --add          # pick your project; when asked for an alias, type: default
firebase deploy --only firestore:rules
```

## Step 6: Run it

```bash
npm run dev
```

Open **http://localhost:5173**, sign in with Google, and you're in. On the empty Pantry page, **Try a sample kitchen** fills the app with example data so you can try everything. Remove it later in **Settings → Your data**.

While `npm run dev` is running, saving any file updates the browser right away. Stop it with **Ctrl + C**.

## Step 7: Put it online (to use it on your phone)

```bash
npm run build                       # makes the finished website in dist/
firebase deploy --only hosting      # uploads it
```

Firebase prints your address, like `https://kitchen-inventory-1234.web.app`. Open it on your phone, and use **Share → Add to Home Screen** to get an app icon.

Run both commands again whenever you change the code.

> The first time, Google sign-in on the live site may say the domain isn't authorized. Fix: Firebase Console → **Authentication → Settings → Authorized domains** and make sure your `.web.app` address is listed (it normally is automatically).

## Step 8: Save it to GitHub

1. Create an empty repository on https://github.com/new (no README, no .gitignore; the project has both).
2. In the VS Code terminal:

   ```bash
   git init
   git add .
   git commit -m "Kitchen Inventory v0.2"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/kitchen-inventory.git
   git push -u origin main
   ```

`.gitignore` already keeps `node_modules/`, the build folders and your `.env.local` / secret files out of GitHub.

## Troubleshooting

| What you see | What to do |
|---|---|
| "Almost there: the app needs your Firebase settings" | `.env.local` is missing or a value is blank. Fix it, then stop (`Ctrl + C`) and restart `npm run dev`. |
| Sign-in pop-up closes immediately | Google sign-in isn't enabled (Step 5.1), or the browser blocked the pop-up. |
| "Your saved data couldn't be loaded" | The rules weren't deployed (`firebase deploy --only firestore:rules`), or Firestore wasn't created. |
| Scanning says it "isn't set up on the server yet" | Normal until you finish [04-server-setup.md](04-server-setup.md). |
| `npm` or `firebase` "command not found" | Close and reopen VS Code after installing Node.js / the Firebase CLI. |
