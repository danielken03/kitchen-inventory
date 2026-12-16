// ------------------------------------------------------------------
// Cloud Functions: server code that runs on Google's computers.
//
// The website calls these by name (see src/backend/firebase/index.js).
// They exist because secret keys (Pinterest, Anthropic) must stay
// private, and because reading recipe blogs has to happen from a server
// (browsers block websites from downloading other websites' pages).
//
//   aiExtract            -> AI reads a receipt photo, label photo or recipe text
//   importRecipeFromUrl  -> reads a recipe from a blog link
//   getPinterestAuthUrl  -> makes the "approve this app" link for Pinterest
//   connectPinterest     -> finishes connecting after the user approves
//   listPinterestBoards  -> the person's boards, so they can pick which to bring in
//   syncPinterestPins    -> copies pins from the chosen boards and reads recipes
//   disconnectPinterest  -> removes the connection and the copied pins
//
// You only need to set up the parts you use: AI features need the
// ANTHROPIC_API_KEY secret, Pinterest features need the Pinterest
// settings. See docs/04-server-setup.md.
// ------------------------------------------------------------------
const crypto = require("crypto");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const { defineSecret, defineString } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

const { buildAuthorizeUrl, requestTokens, pinterestGet, getAllPages, pickImageUrl } = require("./pinterest");
const { readRecipeFromPage } = require("./recipeReader");
const { aiExtract } = require("./aiExtract");

// ---- Settings (see functions/.env.example) ----
// (The defaults let you deploy the AI functions before Pinterest is set up.)
const PINTEREST_APP_ID = defineString("PINTEREST_APP_ID", { default: "" });
const PINTEREST_REDIRECT_URIS = defineString("PINTEREST_REDIRECT_URIS", { default: "" });
// Pinterest is switched on with PINTEREST_ENABLED=true in functions/.env.
// While it's off, the Pinterest secret isn't needed and the two functions
// that use it (connectPinterest, syncPinterestPins) aren't deployed.
const PINTEREST_ENABLED = process.env.PINTEREST_ENABLED === "true";
const PINTEREST_APP_SECRET = PINTEREST_ENABLED ? defineSecret("PINTEREST_APP_SECRET") : null; // stored in Google Secret Manager
const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY"); // stored in Google Secret Manager

// Each person can use the AI this many times per day. Protects your
// Anthropic bill if something goes wrong. Change it if you need more.
const AI_DAILY_LIMIT = 60;

// Run near the US middle, and never start more than 10 copies at once (keeps costs safe).
setGlobalOptions({ region: "us-central1", maxInstances: 10 });

initializeApp();
const db = getFirestore();

// How many blog pages to read per sync. Reading pages is the slow part,
// so we do a batch each time and pick up where we left off next sync.
const MAX_PAGES_TO_READ_PER_SYNC = 40;
const PAGES_TO_READ_AT_ONCE = 5;
// Most boards someone can pick to bring in at once.
const MAX_BOARDS = 20;
// How long the board list is reused before asking Pinterest again.
const BOARD_LIST_CACHE_MS = 30 * 60 * 1000;

// ------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------

/** Makes sure the caller is signed in, and returns their user id. */
function requireSignedIn(request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Please sign in first.");
  }
  return request.auth.uid;
}

/** Pinterest settings must be filled in before the Pinterest functions can work. */
function requirePinterestSettings() {
  if (!PINTEREST_APP_ID.value()) {
    throw new HttpsError("failed-precondition", "Pinterest isn't set up on the server yet. See docs/04-server-setup.md.");
  }
}

function allowedRedirectUris() {
  return PINTEREST_REDIRECT_URIS.value()
    .split(",")
    .map((uri) => uri.trim())
    .filter(Boolean);
}

/** Saves Pinterest tokens where only the server can read them. */
async function saveTokens(uid, tokens, previous = {}) {
  await db
    .collection("pinterestTokens")
    .doc(uid)
    .set({
      accessToken: tokens.access_token,
      // Pinterest doesn't always send a new refresh token; keep the old one if so.
      refreshToken: tokens.refresh_token || previous.refreshToken || null,
      accessTokenExpiresAt: Date.now() + (tokens.expires_in || 0) * 1000,
      updatedAt: Date.now(),
    });
}

/** Returns a working access token, renewing it first if it has expired. */
async function getValidAccessToken(uid) {
  const tokenDoc = await db.collection("pinterestTokens").doc(uid).get();
  if (!tokenDoc.exists) {
    throw new HttpsError("failed-precondition", "Pinterest isn't connected. Connect it in Settings first.");
  }

  const saved = tokenDoc.data();
  const oneMinute = 60 * 1000;
  if (saved.accessTokenExpiresAt - oneMinute > Date.now()) {
    return saved.accessToken; // still good
  }

  if (!saved.refreshToken) {
    throw new HttpsError("failed-precondition", "Your Pinterest login expired. Please disconnect and connect again.");
  }

  const tokens = await requestTokens({
    appId: PINTEREST_APP_ID.value(),
    appSecret: PINTEREST_APP_SECRET.value(),
    form: { grant_type: "refresh_token", refresh_token: saved.refreshToken },
  });
  await saveTokens(uid, tokens, saved);
  return tokens.access_token;
}

/** Runs `task` on every item, a few at a time (so we don't open 40 pages at once). */
async function runInGroups(items, groupSize, task) {
  for (let i = 0; i < items.length; i += groupSize) {
    const group = items.slice(i, i + groupSize);
    await Promise.all(group.map(task));
  }
}

// ------------------------------------------------------------------
// 1. Make the Pinterest approval link
// ------------------------------------------------------------------
exports.getPinterestAuthUrl = onCall(async (request) => {
  const uid = requireSignedIn(request);
  requirePinterestSettings();
  const redirectUri = request.data?.redirectUri;

  if (!allowedRedirectUris().includes(redirectUri)) {
    throw new HttpsError(
      "invalid-argument",
      `This address isn't allowed for Pinterest yet: ${redirectUri}. Add it to PINTEREST_REDIRECT_URIS in functions/.env and to your Pinterest app settings.`
    );
  }

  // A random one-time code. When Pinterest sends the user back, we check
  // this code to make sure the request really started here.
  const state = crypto.randomBytes(24).toString("hex");
  await db.collection("pinterestStates").doc(state).set({
    uid,
    redirectUri,
    createdAt: Date.now(),
  });

  return { url: buildAuthorizeUrl({ appId: PINTEREST_APP_ID.value(), redirectUri, state }) };
});

// ------------------------------------------------------------------
// 2. Finish connecting after the user approves on Pinterest
// ------------------------------------------------------------------
if (PINTEREST_ENABLED) {
exports.connectPinterest = onCall({ secrets: [PINTEREST_APP_SECRET] }, async (request) => {
  const uid = requireSignedIn(request);
  const { code, state } = request.data || {};
  if (!code || !state) {
    throw new HttpsError("invalid-argument", "Missing information from Pinterest. Please try again.");
  }

  // Check the one-time code, then delete it so it can't be reused.
  const stateRef = db.collection("pinterestStates").doc(state);
  const stateDoc = await stateRef.get();
  if (!stateDoc.exists || stateDoc.data().uid !== uid) {
    throw new HttpsError("permission-denied", "This Pinterest link is invalid. Please try connecting again.");
  }
  const { redirectUri, createdAt } = stateDoc.data();
  await stateRef.delete();

  const fifteenMinutes = 15 * 60 * 1000;
  if (createdAt && Date.now() - createdAt > fifteenMinutes) {
    throw new HttpsError("deadline-exceeded", "That took too long. Please try connecting again.");
  }

  // Trade the one-time code for login tokens.
  const tokens = await requestTokens({
    appId: PINTEREST_APP_ID.value(),
    appSecret: PINTEREST_APP_SECRET.value(),
    form: { grant_type: "authorization_code", code, redirect_uri: redirectUri },
  });
  await saveTokens(uid, tokens);

  // Get their Pinterest username to show in Settings.
  const account = await pinterestGet(tokens.access_token, "/user_account");

  await db.collection("users").doc(uid).set(
    {
      pinterestConnected: true,
      pinterestUsername: account.username || null,
      pinterestConnectedAt: Date.now(),
    },
    { merge: true }
  );

  return { username: account.username || null };
});
}

// ------------------------------------------------------------------
// 3. Copy boards and pins into the database, and read recipe ingredients
// ------------------------------------------------------------------
if (PINTEREST_ENABLED) {
/**
 * Lists the person's boards (name, pin count, cover picture) so they can
 * choose which ones to bring into the app. Also says which are chosen now.
 */
exports.listPinterestBoards = onCall({ secrets: [PINTEREST_APP_SECRET] }, async (request) => {
  const uid = requireSignedIn(request);
  const userRef = db.collection("users").doc(uid);
  const userData = (await userRef.get()).data() || {};
  const chosen = userData.pinterestBoardIds || [];

  // Only board names, covers and pin counts are asked for here (about one
  // Pinterest request per 100 boards), never the pins themselves. The list
  // is kept for a while so reopening "Choose boards" doesn't ask again.
  const cache = userData.pinterestBoardsCache;
  if (cache && Date.now() - cache.at < BOARD_LIST_CACHE_MS && !request.data?.refresh) {
    return { chosenIds: chosen, boards: cache.boards };
  }

  const accessToken = await getValidAccessToken(uid);
  const boards = (await getAllPages(accessToken, "/boards")).map((board) => ({
    id: String(board.id),
    name: board.name || "Untitled board",
    pinCount: board.pin_count ?? null,
    imageUrl: board.media?.image_cover_url || null,
  }));
  await userRef.set({ pinterestBoardsCache: { at: Date.now(), boards } }, { merge: true });
  return { chosenIds: chosen, boards };
});

exports.syncPinterestPins = onCall(
  { secrets: [PINTEREST_APP_SECRET], timeoutSeconds: 300, memory: "512MiB" },
  async (request) => {
    const uid = requireSignedIn(request);
    const accessToken = await getValidAccessToken(uid);
    const userRef = db.collection("users").doc(uid);

    // Which boards to bring in. The app sends the person's picks from
    // Settings; we save them so the next "Sync" uses the same boards.
    let boardIds = Array.isArray(request.data?.boardIds)
      ? request.data.boardIds.map(String).filter((id) => /^\d+$/.test(id)).slice(0, MAX_BOARDS)
      : null;
    if (boardIds) {
      await userRef.set({ pinterestBoardIds: boardIds }, { merge: true });
    } else {
      boardIds = (await userRef.get()).data()?.pinterestBoardIds || [];
    }
    if (boardIds.length === 0) {
      throw new HttpsError("failed-precondition", "Pick at least one board to bring in.");
    }

    // Step A: the pins on each chosen board only, so huge accounts stay
    // within Pinterest's limits. Board names come from the saved board list
    // (no extra request); a board missing from it is looked up by itself.
    const cachedBoards = (await userRef.get()).data()?.pinterestBoardsCache?.boards || [];
    const boards = [];
    for (const id of boardIds) {
      const cached = cachedBoards.find((board) => board.id === id);
      boards.push(cached ? { id, name: cached.name } : await pinterestGet(accessToken, `/boards/${id}`));
    }
    const pinsWithBoards = [];
    for (const board of boards) {
      const pins = await getAllPages(accessToken, `/boards/${board.id}/pins`);
      for (const pin of pins) {
        pinsWithBoards.push({ pin, board });
      }
    }

    // Step B: look at what we already saved, so we don't re-read blogs we've already read.
    const pinsCollection = db.collection("users").doc(uid).collection("pinterestPins");
    const savedSnapshot = await pinsCollection.get();
    const savedPins = new Map(savedSnapshot.docs.map((doc) => [doc.id, doc.data()]));

    // "readable" is null/missing for pins whose blog we haven't checked yet.
    const pinsToRead = pinsWithBoards
      .filter(({ pin }) => pin.link && savedPins.get(pin.id)?.readable == null)
      .slice(0, MAX_PAGES_TO_READ_PER_SYNC);

    // Step C: read those blogs, a few at a time.
    const recipesFound = new Map(); // pin id -> { title, ingredientLines } or null
    await runInGroups(pinsToRead, PAGES_TO_READ_AT_ONCE, async ({ pin }) => {
      recipesFound.set(pin.id, await readRecipeFromPage(pin.link));
    });

    // Step D: save everything. BulkWriter handles large numbers of writes for us.
    const writer = db.bulkWriter();
    let stillToRead = 0;

    for (const { pin, board } of pinsWithBoards) {
      const previous = savedPins.get(pin.id) || {};

      let readable = previous.readable ?? null;
      let ingredientLines = previous.ingredientLines || [];
      let recipeTitle = previous.recipeTitle || null;

      if (!pin.link) {
        readable = false; // a pin with no link has no blog to read
        ingredientLines = [];
      } else if (recipesFound.has(pin.id)) {
        const recipe = recipesFound.get(pin.id);
        readable = Boolean(recipe && recipe.ingredientLines.length > 0);
        ingredientLines = recipe?.ingredientLines || [];
        recipeTitle = recipe?.title || null;
      }

      if (readable == null) stillToRead += 1;

      writer.set(pinsCollection.doc(pin.id), {
        pinId: pin.id,
        title: pin.title || "",
        description: pin.description || "",
        link: pin.link || null,
        imageUrl: pickImageUrl(pin),
        boardId: board.id,
        boardName: board.name || "",
        readable,
        ingredientLines,
        recipeTitle,
        hidden: previous.hidden === true, // removed in the app: stay hidden
        syncedAt: Date.now(),
      });
    }

    // Remove pins that were deleted on Pinterest.
    const currentPinIds = new Set(pinsWithBoards.map(({ pin }) => pin.id));
    for (const savedId of savedPins.keys()) {
      if (!currentPinIds.has(savedId)) writer.delete(pinsCollection.doc(savedId));
    }

    await writer.close();

    await userRef.set(
      {
        pinterestLastSyncedAt: Date.now(),
        pinterestPinCount: pinsWithBoards.length,
        pinterestBoardNames: boards.map((board) => board.name || "Untitled board"),
      },
      { merge: true }
    );

    return {
      pinCount: pinsWithBoards.length,
      readCount: pinsToRead.length,
      remainingToRead: stillToRead,
    };
  }
);
}

// ------------------------------------------------------------------
// 4. Disconnect Pinterest
// ------------------------------------------------------------------
exports.disconnectPinterest = onCall(async (request) => {
  const uid = requireSignedIn(request);

  await db.collection("pinterestTokens").doc(uid).delete();

  // Delete the copied pins. (Nothing is deleted on Pinterest itself.)
  const pinsCollection = db.collection("users").doc(uid).collection("pinterestPins");
  const pins = await pinsCollection.get();
  const writer = db.bulkWriter();
  pins.docs.forEach((doc) => writer.delete(doc.ref));
  await writer.close();

  await db.collection("users").doc(uid).set(
    {
      pinterestConnected: false,
      pinterestUsername: FieldValue.delete(),
      pinterestLastSyncedAt: FieldValue.delete(),
      pinterestPinCount: FieldValue.delete(),
      pinterestBoardIds: FieldValue.delete(),
      pinterestBoardNames: FieldValue.delete(),
      pinterestBoardsCache: FieldValue.delete(),
    },
    { merge: true }
  );

  return { ok: true };
});

// ------------------------------------------------------------------
// 5. AI: read a receipt photo, a product label photo, or recipe text
// ------------------------------------------------------------------
exports.aiExtract = onCall(
  { secrets: [ANTHROPIC_API_KEY], timeoutSeconds: 120, memory: "512MiB" },
  async (request) => {
    const uid = requireSignedIn(request);
    if (!ANTHROPIC_API_KEY.value()) {
      throw new HttpsError("failed-precondition", "AI scanning isn't set up on the server yet. See docs/04-server-setup.md.");
    }
    await countAiUse(uid);
    return aiExtract(request.data, ANTHROPIC_API_KEY.value());
  }
);

/**
 * Counts AI uses per person per day, and refuses past AI_DAILY_LIMIT.
 * Stored in aiUsage/{uid} as { day: "2026-11-12", count: 3 }.
 * (The website can't read or change this collection; see firestore.rules.)
 */
async function countAiUse(uid) {
  const ref = db.collection("aiUsage").doc(uid);
  const today = new Date().toISOString().slice(0, 10);

  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const saved = snapshot.exists ? snapshot.data() : {};
    const count = saved.day === today ? saved.count || 0 : 0;
    if (count >= AI_DAILY_LIMIT) {
      throw new HttpsError("resource-exhausted", `You've reached today's limit of ${AI_DAILY_LIMIT} scans. It resets tomorrow.`);
    }
    transaction.set(ref, { day: today, count: count + 1 });
  });
}

// ------------------------------------------------------------------
// 6. Import a recipe from a web link
// ------------------------------------------------------------------
exports.importRecipeFromUrl = onCall({ timeoutSeconds: 30 }, async (request) => {
  requireSignedIn(request);
  const url = String(request.data?.url || "").trim();

  if (!isSafePublicUrl(url)) {
    throw new HttpsError("invalid-argument", "Please use a normal web address that starts with https://");
  }

  const recipe = await readRecipeFromPage(url);
  if (!recipe) {
    throw new HttpsError(
      "not-found",
      "Couldn't find a recipe on that page. Some sites block this; try copying the recipe text and using \"Paste a recipe\" instead."
    );
  }
  return recipe;
});

/**
 * Only allow normal public https websites. This stops someone from
 * using our server to reach private addresses (like the server's own
 * internal network), a trick known as SSRF.
 */
function isSafePublicUrl(text) {
  let url;
  try {
    url = new URL(text);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  const looksLikeIpAddress = /^[\d.]+$/.test(host) || host.includes(":");
  const privateName = host === "localhost" || host.endsWith(".local") || host.endsWith(".internal");
  return !looksLikeIpAddress && !privateName && host.includes(".");
}

// ------------------------------------------------------------------
// 7. Send feedback / bug reports to Daniel's email (through Resend)
// ------------------------------------------------------------------
// Used by Settings → Send feedback and the form on /privacy (which works
// without signing in). Emails come from "Kitchen by KennDoesDev" with
// "[Kitchen]" at the start of the subject, so they're easy to tell apart
// from the games site's feedback.
const RESEND_API_KEY = defineSecret("RESEND_API_KEY"); // stored in Google Secret Manager
const FEEDBACK_TO = "daniel@kenndoesdev.com";
// Resend's shared test sender. It can only send to the Resend account's own
// email, which is all we need. Switch to e.g. feedback@kenndoesdev.com once
// that domain is verified in Resend.
const FEEDBACK_FROM = "Kitchen by KennDoesDev <onboarding@resend.dev>";
const FEEDBACK_DAILY_LIMIT = 5; // per person (or per internet connection when signed out)

exports.sendFeedback = onCall({ secrets: [RESEND_API_KEY], timeoutSeconds: 20 }, async (request) => {
  const data = request.data || {};

  // Hidden "website" field: people never see it, spam bots fill it in.
  // Pretend it worked so the bot moves on.
  if (data.website) return { ok: true };

  const kind = data.kind === "bug" ? "Bug report" : "Feedback";
  const message = String(data.message || "").trim();
  if (message.length < 3) throw new HttpsError("invalid-argument", "Please write a message first.");
  if (message.length > 4000) throw new HttpsError("invalid-argument", "That message is too long (4,000 characters max).");

  const replyEmail = String(data.email || "").trim();
  if (replyEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyEmail)) {
    throw new HttpsError("invalid-argument", "That email address doesn't look right.");
  }

  // ---- Daily limit, so nobody can flood the inbox ----
  const ip = String(request.rawRequest?.headers?.["x-forwarded-for"] || request.rawRequest?.ip || "unknown").split(",")[0].trim();
  const who = request.auth?.uid
    ? `user_${request.auth.uid}`
    : `ip_${crypto.createHash("sha256").update(ip).digest("hex").slice(0, 24)}`; // the address itself isn't stored
  const today = new Date().toISOString().slice(0, 10);
  const limitRef = db.collection("feedbackLimits").doc(`${who}_${today}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(limitRef);
    const count = snap.exists ? snap.data().count : 0;
    if (count >= FEEDBACK_DAILY_LIMIT) {
      throw new HttpsError("resource-exhausted", `You can send ${FEEDBACK_DAILY_LIMIT} messages a day. Please try again tomorrow, or email ${FEEDBACK_TO}.`);
    }
    tx.set(limitRef, { count: count + 1, day: today });
  });

  // ---- Build the email ----
  const firstLine = message.split("\n")[0].slice(0, 60);
  const subject = `[Kitchen] ${kind}: ${firstLine}${message.length > 60 ? "…" : ""}`;
  const details = [
    `Type: ${kind}`,
    `Sent from: ${String(data.page || "unknown").slice(0, 100)}`,
    `Signed in as: ${request.auth?.token?.email || "not signed in"}`,
    `Reply to: ${replyEmail || "(no email given)"}`,
    `Device: ${String(data.device || "unknown").slice(0, 300)}`,
    `Time: ${new Date().toLocaleString("en-US", { timeZone: "America/Chicago" })} (Central)`,
  ].join("\n");
  const text = `${message}\n\n----------------------------\n${details}\n`;

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY.value()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FEEDBACK_FROM,
      to: [FEEDBACK_TO],
      subject,
      text,
      ...(replyEmail ? { reply_to: replyEmail } : {}),
    }),
  });
  if (!response.ok) {
    console.error("Resend didn't send the feedback email:", response.status, await response.text());
    throw new HttpsError("internal", `Couldn't send that right now. You can email ${FEEDBACK_TO} instead.`);
  }
  return { ok: true };
});
