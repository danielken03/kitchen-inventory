// ------------------------------------------------------------------
// The Recipes page, with tabs:
//   "What can I make?" -> every recipe, best matches first
//   "My recipes"       -> only recipes you added
//   "Pinterest"        -> only your saved pins (Firebase version)
// ------------------------------------------------------------------
import { useState } from "react";
import { Link } from "react-router-dom";
import backend from "@backend";
import { useData } from "../context/DataContext";
import { sortByMatch } from "../lib/matching.js";
import RecipeCard from "../components/RecipeCard";
import Icon from "../components/Icon";

const TABS = [
  { id: "suggestions", label: "What can I make?" },
  { id: "manual", label: "My recipes" },
  backend.features.pinterest && { id: "pinterest", label: "Pinterest" },
].filter(Boolean);

export default function RecipesPage() {
  const { recipes, profile } = useData();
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

  // 3. Sort: best matches first, except "My recipes" which is A–Z.
  visible = activeTab === "manual" ? [...visible].sort((a, b) => a.title.localeCompare(b.title)) : sortByMatch(visible);

  const readyCount = recipes.filter((recipe) => recipe.match.status === "ready").length;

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

      <div className="recipe-grid">
        {visible.map((recipe) => (
          <RecipeCard key={`${recipe.source}-${recipe.id}`} recipe={recipe} />
        ))}
      </div>
    </div>
  );
}
