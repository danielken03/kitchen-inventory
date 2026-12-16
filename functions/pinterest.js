// ------------------------------------------------------------------
// Helpers for talking to the Pinterest API (version 5).
// Pinterest's docs: https://developers.pinterest.com/docs/api/v5/
// ------------------------------------------------------------------
const { HttpsError } = require("firebase-functions/v2/https");

const API_BASE = "https://api.pinterest.com/v5";
const AUTHORIZE_URL = "https://www.pinterest.com/oauth/";
const TOKEN_URL = `${API_BASE}/oauth/token`;

// What we ask permission for: read-only access to boards, pins, and the username.
const SCOPES = ["boards:read", "pins:read", "user_accounts:read"];

/** Builds the Pinterest page where the user approves our app. */
function buildAuthorizeUrl({ appId, redirectUri, state }) {
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: SCOPES.join(","),
    state, // a random code we check later, so nobody can fake the callback
  });
  return `${AUTHORIZE_URL}?${params}`;
}

/**
 * Asks Pinterest for login tokens. Used two ways:
 *   - { grant_type: "authorization_code", code, redirect_uri }  (first connect)
 *   - { grant_type: "refresh_token", refresh_token }            (renewing later)
 *
 * Pinterest returns: { access_token, refresh_token, expires_in, ... }
 */
async function requestTokens({ appId, appSecret, form }) {
  // Pinterest wants the app id and secret sent as "Basic" authentication.
  const credentials = Buffer.from(`${appId}:${appSecret}`).toString("base64");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(form),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error("Pinterest token request failed:", response.status, details);
    if (response.status === 429) {
      throw new HttpsError("resource-exhausted", "Pinterest is limiting requests from this app right now. Please try again in a little while.");
    }
    throw new HttpsError("internal", "Pinterest didn't accept the login. Please try connecting again.");
  }

  return response.json();
}

/** Makes a GET request to the Pinterest API and returns the JSON. */
async function pinterestGet(accessToken, path, query = {}) {
  const queryString = new URLSearchParams(query).toString();
  const url = `${API_BASE}${path}${queryString ? `?${queryString}` : ""}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    const details = await response.text();
    console.error(`Pinterest GET ${path} failed:`, response.status, details);
    // 403/429 usually mean too many requests for our Pinterest access level
    // (Trial access allows about 1,000 a day across everyone).
    if (response.status === 403 || response.status === 429) {
      throw new HttpsError(
        "resource-exhausted",
        "Pinterest is limiting how much this app can read right now. Pick fewer or smaller boards, or try again later."
      );
    }
    throw new HttpsError("internal", `Pinterest request failed (${response.status}). Please try again later.`);
  }

  return response.json();
}

/**
 * Pinterest returns long lists in "pages". Each page includes a "bookmark"
 * that points to the next page. This keeps asking until there are no more.
 */
async function getAllPages(accessToken, path, query = {}) {
  const allItems = [];
  let bookmark = null;
  const MAX_PAGES = 25; // safety limit (25 pages x 100 = 2,500 items)

  for (let page = 0; page < MAX_PAGES; page++) {
    const pageQuery = { ...query, page_size: 100 };
    if (bookmark) pageQuery.bookmark = bookmark;

    const result = await pinterestGet(accessToken, path, pageQuery);
    allItems.push(...(result.items || []));

    bookmark = result.bookmark;
    if (!bookmark) break; // no more pages
  }

  return allItems;
}

/** Picks a good-sized picture from a pin. */
function pickImageUrl(pin) {
  const images = pin.media?.images || {};
  return (
    images["600x"]?.url ||
    images["400x300"]?.url ||
    images["1200x"]?.url ||
    images["150x150"]?.url ||
    pin.media?.cover_image_url || // video pins
    null
  );
}

module.exports = {
  buildAuthorizeUrl,
  requestTokens,
  pinterestGet,
  getAllPages,
  pickImageUrl,
};
