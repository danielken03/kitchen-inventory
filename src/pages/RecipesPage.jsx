// ------------------------------------------------------------------
// The Recipes page, with tabs:
//   "What can I make?" -> every recipe, best matches first
//   "My recipes"       -> only recipes you added
//   "Pinterest"        -> only your saved pins (Firebase version)
//
// "Select" lets you tick several recipes and remove them in one go.
// Your own recipes are deleted; Pinterest pins are hidden from the app
// (they stay on Pinterest and won't come back on the next sync).
// ------------------------------------------------------------------
import { useState } from "react";
import { Link } from "react-router-dom";
import backend from "@backend";
import { useData } from "../context/DataContext";
import { useConfirm, useToast } from "../context/FeedbackContext";
import { removeRecipes } from "../services/recipeService";
import { sortByMatch } from "../lib/matching.js";
import { readPreferences } from "../lib/preferences.js";
import RecipeCard from "../components/RecipeCard";
import Icon from "../components/Icon";

const TABS = [
  { id: "suggestions", label: "What can I make?" },
  { id: "manual", label: "My recipes" },
  backend.features.pinterest && { id: "pinterest", label: "Pinterest" },
].filter(Boolean);

export default function RecipesPage() {
  const { uid, recipes, profile } = useData();
  const confirm = useConfirm();
  const toast = useToast();
  const [selecting, setSelecting] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [removing, setRemoving] = useState(false);
  const [activeTab, setActiveTab] = useState("suggestions");
  const [search, setSearch] = useState("");
  const [readyOnly, setReadyOnly] = useState(false);

  // 1. Pick which recipes this tab shows.
  let visible = recipes;
  if (activeTab === "manual") visible = recipes.filter((recipe) => recipe.source === "manual");
  if (activeTab === "pinterest") visible = recipes.filter((recipe) => recipe.source === "pinterest");

  // 2. Apply the search box and the "ready to cook" filter.
  const searchText = search.trim().toLowerCase();
  if (searchText) visible = visible.filter((recipe) => recipe.title.toLowerCase().includes(searchText));
  if (readyOnly) visible = visible.filter((recipe) => recipe.match.status === "ready");

  // Settings → Preferences: on "What can I make?", hide recipes missing too much.
  const { maxMissing } = readPreferences(profile);
  let hiddenByMissing = 0;
  if (activeTab === "suggestions" && maxMissing != null) {
    const before = visible.length;
    visible = visible.filter((recipe) => recipe.match.status !== "missing" || recipe.match.missing.length <= maxMissing);
    hiddenByMissing = before - visible.length;
  }

  // 3. Sort: best matches first, except "My recipes" which is A–Z.
  visible = activeTab === "manual" ? [...visible].sort((a, b) => a.title.localeCompare(b.title)) : sortByMatch(visible);

  const readyCount = recipes.filter((recipe) => recipe.match.status === "ready").length;

  // ---- Select mode ----
  const keyOf = (recipe) => `${recipe.source}-${recipe.id}`;
  const selectedRecipes = recipes.filter((recipe) => selectedKeys.has(keyOf(recipe)));

  function toggleSelected(recipe) {
    setSelectedKeys((keys) => {
      const next = new Set(keys);
      if (next.has(keyOf(recipe))) next.delete(keyOf(recipe));
      else next.add(keyOf(recipe));
      return next;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelectedKeys(new Set());
  }

  async function handleRemove() {
    const count = selectedRecipes.length;
    const pinCount = selectedRecipes.filter((recipe) => recipe.source === "pinterest").length;
    const ok = await confirm({
      title: `Remove ${count} ${count === 1 ? "recipe" : "recipes"}?`,
      message:
        pinCount > 0
          ? "Your own recipes will be deleted. Pinterest pins are only removed from this app; they stay on Pinterest."
          : "This can't be undone.",
      confirmLabel: "Remove",
      danger: true,
    });
    if (!ok) return;
    setRemoving(true);
    try {
      await removeRecipes(uid, selectedRecipes);
      toast(`Removed ${count} ${count === 1 ? "recipe" : "recipes"}.`);
      stopSelecting();
    } catch (error) {
      toast(`Couldn't remove: ${error.message}`);
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Recipes</h1>
          <p className="muted">
            {readyCount} {readyCount === 1 ? "recipe" : "recipes"} you can make right now
          </p>
        </div>
        <Link to="/recipes/new" className="button button--primary">
          + Add recipe
        </Link>
      </header>

      <div className="tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`tab ${activeTab === tab.id ? "tab--active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {recipes.length > 0 && (
        <div className="toolbar">
          <input
            className="search-input"
            type="search"
            placeholder="Search recipes…"
            aria-label="Search recipes"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <label className="toggle">
            <input type="checkbox" checked={readyOnly} onChange={(event) => setReadyOnly(event.target.checked)} />
            Ready to cook only
          </label>
          <button type="button" className="button" onClick={() => (selecting ? stopSelecting() : setSelecting(true))}>
            {selecting ? "Done" : "Select"}
          </button>
        </div>
      )}

      {activeTab === "pinterest" && !profile.pinterestConnected && (
        <div className="notice">
          Connect your Pinterest account in <Link to="/settings">Settings</Link> to see your saved recipes here.
        </div>
      )}

      {recipes.length === 0 && activeTab !== "pinterest" && (
        <div className="empty-state">
          <div className="empty-state__icon"><Icon name="notebook" size={40} /></div>
          <h2>No recipes yet</h2>
          <p>
            Add a recipe from your own recipe book{backend.features.pinterest ? ", or connect Pinterest in Settings" : ""}. To
            look around first, add the sample kitchen from the Pantry page.
          </p>
          <Link to="/recipes/new" className="button button--primary">
            Add a recipe
          </Link>
        </div>
      )}

      {recipes.length > 0 && visible.length === 0 && <p className="muted">No recipes match.</p>}
      {hiddenByMissing > 0 && (
        <p className="muted small">
          {hiddenByMissing} {hiddenByMissing === 1 ? "recipe is" : "recipes are"} hidden for missing more than {maxMissing}{" "}
          {maxMissing === 1 ? "ingredient" : "ingredients"} (<Link to="/settings/preferences">change</Link>).
        </p>
      )}

      <div className="recipe-grid">
        {visible.map((recipe) => (
          <RecipeCard
            key={keyOf(recipe)}
            recipe={recipe}
            selecting={selecting}
            selected={selectedKeys.has(keyOf(recipe))}
            onToggle={() => toggleSelected(recipe)}
          />
        ))}
      </div>

      {selecting && (
        <div className="select-bar" role="region" aria-label="Selected recipes">
          <span>
            {selectedRecipes.length === 0 ? "Tap recipes to select them" : `${selectedRecipes.length} selected`}
          </span>
          <div className="select-bar__actions">
            <button type="button" className="button" onClick={stopSelecting}>
              Cancel
            </button>
            <button
              type="button"
              className="button button--danger"
              onClick={handleRemove}
              disabled={removing || selectedRecipes.length === 0}
              aria-label={`Remove ${selectedRecipes.length} selected`}
            >
              <Icon name="trash" size={18} /> Remove
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
