// ------------------------------------------------------------------
// The website side of the Pinterest connection (Firebase version only).
//
// The website never talks to Pinterest directly. It asks our Cloud
// Functions (in the /functions folder) to do it, because they run on a
// server where the Pinterest App Secret stays private.
//
// The connect flow:
//   1. startPinterestConnect() asks the server for a Pinterest approval
//      link and sends the user there.
//   2. The user approves on Pinterest, and Pinterest sends them back to
//      /pinterest/callback on our site with a one-time code.
//   3. PinterestCallbackPage calls finishPinterestConnect(code, state),
//      and the server trades the code for a login token and saves it.
// ------------------------------------------------------------------
import backend from "@backend";

const FEATURE = "The Pinterest connection";

/** Where Pinterest sends the user back to. Must be listed in your Pinterest app settings. */
export function pinterestRedirectUri() {
  return `${window.location.origin}/pinterest/callback`;
}

export async function startPinterestConnect() {
  const result = await backend.callServer(
    "getPinterestAuthUrl",
    { redirectUri: pinterestRedirectUri() },
    { featureName: FEATURE }
  );
  window.location.href = result.url; // leave our site and go to Pinterest
}

export async function finishPinterestConnect(code, state) {
  return backend.callServer("connectPinterest", { code, state }, { featureName: FEATURE });
}

/** Copies boards and pins into the database and reads recipe ingredients from the blogs. */
export async function syncPinterestPins() {
  return backend.callServer("syncPinterestPins", {}, { timeout: 300000, featureName: FEATURE });
}

export async function disconnectPinterest() {
  await backend.callServer("disconnectPinterest", {}, { featureName: FEATURE });
}
