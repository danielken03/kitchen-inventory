// ------------------------------------------------------------------
// Preferences (Settings → Preferences) that follow your account, so
// your phone and laptop act the same. They're saved on your profile
// as { preferences: {...} }. Appearance is the exception: it's per
// device and lives in lib/theme.js.
// ------------------------------------------------------------------

export const DEFAULT_PREFERENCES = {
  keepAwake: true, //            keep the screen on while a recipe is open
  units: "all", //               "all" | "us" | "metric": which units the dropdowns offer
  maxMissing: null, //           "What can I make?" hides recipes missing more than this (null = show all)
  shoppingOrder: "section", //   "section" (store sections) | "az" (A to Z)
  clearListAfterReceipt: true, // scanning a receipt takes what you bought off the shopping list
};

/** The person's preferences, with defaults filled in for anything not set yet. */
export function readPreferences(profile) {
  return { ...DEFAULT_PREFERENCES, ...(profile?.preferences || {}) };
}
