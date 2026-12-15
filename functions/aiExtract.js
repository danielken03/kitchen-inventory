// ------------------------------------------------------------------
// Asks Claude (Anthropic's AI) to read a receipt photo, a product
// label photo, or pasted recipe text, and answer in JSON.
//
// The instructions for each kind live in aiPrompts.json, which the
// hosted test copy of the app shares, so both versions behave the same.
//
// This runs on the server so your Anthropic API key stays private.
// API docs: https://platform.claude.com/docs/en/api/overview
// ------------------------------------------------------------------
const { HttpsError } = require("firebase-functions/v2/https");
const prompts = require("./aiPrompts.json");

// Which Claude model reads the photos. Sonnet is fast, reads receipts
// well, and costs about a cent or two per receipt.
// Model list: https://platform.claude.com/docs/en/about-claude/models
const MODEL = "claude-sonnet-5-5";
const API_URL = "https://api.anthropic.com/v1/messages";

const KINDS = ["receipt", "label", "recipeText"];
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BASE64_LENGTH = 7_000_000; // about 5 MB of image data
const MAX_TEXT_LENGTH = 20000;
const MAX_RECEIPT_PHOTOS = 4; // must match MAX_RECEIPT_PHOTOS in src/pages/ScanPage.jsx

/**
 * request: { kind, images?: [{ data, mediaType }], text?, knownNames?, knownCodes? }
 * (A receipt may be 1-4 photos: sections of one long receipt, top to bottom.)
 * Returns the parsed JSON answer.
 */
async function aiExtract(request, apiKey) {
  const { kind, images, text, knownNames, knownCodes } = request || {};

  // ---- 1. Check what the website sent ----
  if (!KINDS.includes(kind)) throw new HttpsError("invalid-argument", "Unknown scan type.");
  if (kind === "recipeText" && !text?.trim()) throw new HttpsError("invalid-argument", "Paste some recipe text first.");
  if (kind !== "recipeText") {
    const maxPhotos = kind === "receipt" ? MAX_RECEIPT_PHOTOS : 1;
    if (!Array.isArray(images) || images.length === 0) throw new HttpsError("invalid-argument", "No photo was sent.");
    if (images.length > maxPhotos) throw new HttpsError("invalid-argument", `Send at most ${maxPhotos} photo(s).`);
    for (const image of images) {
      if (!ALLOWED_IMAGE_TYPES.includes(image?.mediaType)) throw new HttpsError("invalid-argument", "Please use a JPEG or PNG photo.");
      if (typeof image.data !== "string" || image.data.length > MAX_IMAGE_BASE64_LENGTH) throw new HttpsError("invalid-argument", "That photo is too large.");
    }
  }

  // ---- 2. Build the message for Claude ----
  const instructions = [...prompts[kind]];
  if (Array.isArray(knownNames) && knownNames.length) {
    instructions.push("", `The user's known pantry names: ${knownNames.slice(0, 200).map(String).join(", ")}`);
  }
  if (kind === "receipt" && Array.isArray(knownCodes) && knownCodes.length) {
    // "GV CHKN BRST 2LB = Chicken breast" lines from the starter list and the person's own fixes.
    // Each line is cut to 120 characters so the instructions stay a sensible size.
    instructions.push("", "Known receipt codes:", ...knownCodes.slice(0, 300).map((line) => String(line).slice(0, 120)));
  }

  const content = [];
  if (kind === "recipeText") {
    content.push({ type: "text", text: `Here is the text:\n<<<\n${text.slice(0, MAX_TEXT_LENGTH)}\n>>>` });
  } else {
    for (const image of images) {
      content.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
    }
    content.push({
      type: "text",
      text:
        images.length > 1
          ? `These ${images.length} photos are sections of ONE receipt, in order from top to bottom. Neighboring photos may overlap: list each item only once, even if it appears in two photos.`
          : "The photo is attached above.",
    });
  }

  // ---- 3. Send it ----
  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 8000,
      system: instructions.join("\n"),
      messages: [{ role: "user", content }],
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    console.error("Claude API error:", response.status, details);
    if (response.status === 401) throw new HttpsError("failed-precondition", "The Anthropic API key on the server isn't valid.");
    if (response.status === 429) throw new HttpsError("resource-exhausted", "The AI is busy. Wait a minute and try again.");
    throw new HttpsError("internal", "The AI couldn't read that right now. Please try again.");
  }

  // ---- 4. Read the answer ----
  const result = await response.json();
  const answerText = (result.content || [])
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n");

  return parseJson(answerText);
}

/** Pulls the JSON out of the answer, even if it's wrapped in ```json fences. */
function parseJson(answerText) {
  const start = answerText.indexOf("{");
  const end = answerText.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new HttpsError("internal", "The AI's answer couldn't be read. Please try again.");
  }
  try {
    return JSON.parse(answerText.slice(start, end + 1));
  } catch {
    throw new HttpsError("internal", "The AI's answer couldn't be read. Please try again.");
  }
}

module.exports = { aiExtract, parseJson };
