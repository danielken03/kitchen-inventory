// ------------------------------------------------------------------
// Settings → Preferences: how the app looks and behaves on this device.
//
// Right now: Appearance (Automatic / Light / Dark, see lib/theme.js).
// New per-device preferences go here as their own <section className="card">.
// ------------------------------------------------------------------
import { useState } from "react";
import { Link } from "react-router-dom";
import { THEME_CHOICES, getThemeChoice, setThemeChoice } from "../lib/theme.js";

export default function PreferencesPage() {
  return (
    <div className="settings">
      <Link to="/settings" className="back-link">
        ‹ Settings
      </Link>
      <header className="page-header">
        <h1>Preferences</h1>
      </header>
      <AppearanceSection />
    </div>
  );
}

/** Automatic / Light / Dark. Saved on this device only (lib/theme.js). */
function AppearanceSection() {
  const [choice, setChoice] = useState(getThemeChoice);

  function pick(next) {
    setChoice(next);
    setThemeChoice(next);
  }

  return (
    <section className="card">
      <h2>Appearance</h2>
      <div className="segmented segmented--roomy" role="group" aria-label="Appearance">
        {THEME_CHOICES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={choice === value}
            className={choice === value ? "segmented__option--active" : ""}
            onClick={() => pick(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="muted small">Automatic follows your phone's light or dark setting. Saved on this device.</p>
    </section>
  );
}
