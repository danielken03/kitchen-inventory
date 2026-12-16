// ------------------------------------------------------------------
// Appearance: Automatic (follow the phone), Light or Dark.
//
// The choice is saved on this device only (localStorage), so a phone and
// a laptop can each have their own. The colors themselves live in
// styles.css: setting data-theme="light" or "dark" on <html> picks one
// set; no data-theme means "follow the phone's setting".
//
// index.html runs a tiny copy of applyTheme() before the page draws, so
// there's no flash of the wrong colors when the app opens.
// ------------------------------------------------------------------
const KEY = "kitchen-theme";
export const THEME_CHOICES = [
  ["auto", "Automatic"],
  ["light", "Light"],
  ["dark", "Dark"],
];

// The phone's browser bar color for each mode (matches styles.css).
const BAR_COLORS = { light: "#3b5bdb", dark: "#191919" };

/** The saved choice: "auto", "light" or "dark". */
export function getThemeChoice() {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : "auto";
  } catch {
    return "auto"; // storage blocked (private mode, claude.ai test copy)
  }
}

/** Saves the choice and switches colors right away. */
export function setThemeChoice(choice) {
  try {
    if (choice === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Couldn't save; it still applies until the page is closed.
  }
  applyTheme(choice);
}

/** Puts the choice on the page. */
export function applyTheme(choice) {
  const root = document.documentElement;
  if (choice === "light" || choice === "dark") root.dataset.theme = choice;
  else delete root.dataset.theme;

  // Browser bar color: fixed when forced, otherwise one per phone setting.
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    const mode = meta.media.includes("dark") ? "dark" : "light";
    meta.content = choice === "auto" ? BAR_COLORS[mode] : BAR_COLORS[choice];
  });
}
