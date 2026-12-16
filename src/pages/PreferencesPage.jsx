// ------------------------------------------------------------------
// Settings → Preferences: how the app looks and behaves on this device.
//
// Appearance is saved on this device (lib/theme.js). Everything else is
// saved on your account (lib/preferences.js), so all your devices match.
// ------------------------------------------------------------------
import { useState } from "react";
import { Link } from "react-router-dom";
import backend from "@backend";
import { useData } from "../context/DataContext";
import { useToast } from "../context/FeedbackContext";
import { THEME_CHOICES, getThemeChoice, setThemeChoice } from "../lib/theme.js";
import { readPreferences } from "../lib/preferences.js";

export default function PreferencesPage() {
  const { uid, profile } = useData();
  const toast = useToast();
  const prefs = readPreferences(profile);

  async function save(key, value) {
    try {
      await backend.saveProfile(uid, { preferences: { ...prefs, [key]: value } });
    } catch (error) {
      toast(`Couldn't save: ${error.message}`);
    }
  }

  return (
    <div className="settings">
      <Link to="/settings" className="back-link">
        ‹ Settings
      </Link>
      <header className="page-header">
        <h1>Preferences</h1>
      </header>
      <AppearanceSection />

      <section className="card">
        <h2>Cooking</h2>
        <Switch
          label="Keep screen awake on recipes"
          hint="Your phone won't dim or lock while a recipe is open."
          checked={prefs.keepAwake}
          onChange={(value) => save("keepAwake", value)}
        />
      </section>

      <section className="card">
        <h2>Units</h2>
        <Segmented
          label="Units"
          options={[["us", "US"], ["metric", "Metric"], ["all", "All"]]}
          value={prefs.units}
          onChange={(value) => save("units", value)}
        />
        <p className="muted small">
          Which units the dropdowns offer. US: lb, oz, cups, gallons. Metric: g, kg, ml, liters. Both always include
          count, can, package, tbsp, tsp and the like.
        </p>
      </section>

      <section className="card">
        <h2>What can I make?</h2>
        <label className="field">
          <span>Show recipes missing up to</span>
          <select
            value={prefs.maxMissing ?? "any"}
            onChange={(event) => save("maxMissing", event.target.value === "any" ? null : Number(event.target.value))}
          >
            <option value="any">Any number of ingredients</option>
            <option value="0">0 (only ready to cook)</option>
            <option value="1">1 ingredient</option>
            <option value="2">2 ingredients</option>
            <option value="3">3 ingredients</option>
            <option value="5">5 ingredients</option>
          </select>
        </label>
        <p className="muted small">Recipes missing more than this are hidden from "What can I make?". They still show under My recipes and Pinterest.</p>
      </section>

      <section className="card">
        <h2>Shopping list</h2>
        <Segmented
          label="Sort the list"
          options={[["section", "By store section"], ["az", "A to Z"]]}
          value={prefs.shoppingOrder}
          onChange={(value) => save("shoppingOrder", value)}
        />
        <Switch
          label="Scanning a receipt updates the list"
          hint="Takes what you bought off the list. Buy 2 of the 5 cans on your list and it'll say 3."
          checked={prefs.clearListAfterReceipt}
          onChange={(value) => save("clearListAfterReceipt", value)}
        />
      </section>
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

/** An on/off switch with a label and a hint underneath. */
function Switch({ label, hint, checked, onChange }) {
  return (
    <label className="pref-switch">
      <span className="pref-switch__text">
        <span className="pref-switch__label">{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

/** A row of buttons where one is picked (like the Appearance choices). */
function Segmented({ label, options, value, onChange }) {
  return (
    <div className="segmented segmented--roomy" role="group" aria-label={label}>
      {options.map(([optionValue, optionLabel]) => (
        <button
          key={optionValue}
          type="button"
          aria-pressed={value === optionValue}
          className={value === optionValue ? "segmented__option--active" : ""}
          onClick={() => onChange(optionValue)}
        >
          {optionLabel}
        </button>
      ))}
    </div>
  );
}
