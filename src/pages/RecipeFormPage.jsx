// ------------------------------------------------------------------
// Add or edit one of your own recipes.
//
// The same page handles both:
//   /recipes/new              -> blank form (or a draft passed in)
//   /recipes/manual/:id/edit  -> form filled with the existing recipe
//
// Ways to fill in a new recipe:
//   - type it row by row
//   - "Paste a list": one ingredient per line, split into rows (no AI)
//   - "Import": paste a whole recipe and have the AI sort it into the
//     form, or (Firebase version) give a web link
// ------------------------------------------------------------------
import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import backend from "@backend";
import { useData } from "../context/DataContext";
import { useToast } from "../context/FeedbackContext";
import { addRecipe, importRecipeFromUrl, readRecipeText, updateRecipe } from "../services/recipeService";
import { parseIngredientLine, parseIngredientLines } from "../lib/ingredientParser.js";
import UnitSelect from "../components/UnitSelect";
import Icon from "../components/Icon";

const EMPTY_ROW = { quantity: "", unit: "", name: "" };
const BLANK_ROWS = () => [{ ...EMPTY_ROW }, { ...EMPTY_ROW }, { ...EMPTY_ROW }];

export default function RecipeFormPage() {
  const { id } = useParams(); // only present when editing
  const location = useLocation();
  const { recipes } = useData();

  const existing = id ? recipes.find((recipe) => recipe.source === "manual" && recipe.id === id) : null;

  // When editing, wait until the recipe has loaded so the form starts filled in.
  if (id && !existing) {
    return <p className="muted">Loading recipe…</p>;
  }

  // Another page can send a starting draft (e.g. a Pinterest pin's title and link).
  const draft = location.state?.draft || null;

  return <RecipeForm id={id} existing={existing} draft={draft} />;
}

/** Turns a saved recipe's ingredients into editable rows. */
function toRows(ingredients) {
  if (!ingredients?.length) return BLANK_ROWS();
  return ingredients.map((ingredient) => ({
    quantity: ingredient.quantity ?? "",
    unit: ingredient.unit || "",
    name: ingredient.name,
  }));
}

function RecipeForm({ id, existing, draft }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { uid } = useData();
  const isEditing = Boolean(id);
  const start = existing || draft || {};

  const [title, setTitle] = useState(start.title || "");
  const [servings, setServings] = useState(start.servings || "");
  const [rows, setRows] = useState(toRows(start.ingredients));
  const [instructions, setInstructions] = useState(start.instructions || "");
  const [notes, setNotes] = useState(start.notes || "");
  const [sourceUrl, setSourceUrl] = useState(start.link || start.sourceUrl || "");
  const [imageUrl] = useState(start.imageUrl || "");
  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateRow(index, field, value) {
    setRows((current) => current.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setRows((current) => [...current, { ...EMPTY_ROW }]);
  }

  function removeRow(index) {
    setRows((current) => current.filter((_, i) => i !== index));
  }

  /** Turns a pasted ingredient list into rows (no AI needed). */
  function handlePasteConvert() {
    const parsed = parseIngredientLines(pasteText).map((ingredient) => ({
      quantity: ingredient.quantity ?? "",
      unit: ingredient.unit,
      name: ingredient.name,
    }));
    // Keep any rows already filled in, then add the pasted ones.
    setRows((current) => [...current.filter((row) => row.name.trim()), ...parsed]);
    setPasteText("");
    setShowPaste(false);
  }

  /** Fills the whole form from an import (AI text reading or a web link). */
  function fillFromImport(imported) {
    if (imported.title) setTitle(imported.title);
    if (imported.servings) setServings(imported.servings);
    if (imported.ingredients?.length) setRows(imported.ingredients);
    if (imported.instructions) setInstructions(imported.instructions);
    if (imported.notes) setNotes(imported.notes);
    if (imported.sourceUrl) setSourceUrl(imported.sourceUrl);
    toast("Recipe filled in. Check it over, then save.");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!title.trim()) return;

    setSaving(true);
    setError("");
    const recipe = { title, servings, ingredients: rows, instructions, notes, sourceUrl, imageUrl };
    try {
      if (isEditing) {
        await updateRecipe(uid, id, recipe);
        navigate(`/recipes/manual/${id}`);
      } else {
        const newId = await addRecipe(uid, recipe);
        navigate(`/recipes/manual/${newId}`, { replace: true });
      }
      toast("Recipe saved");
    } catch (err) {
      console.error(err);
      setError(err.message || "Couldn't save the recipe. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div className="recipe-form">
      <Link to="/recipes" className="back-link">
        ‹ Recipes
      </Link>
      <h1>{isEditing ? "Edit recipe" : "Add a recipe"}</h1>

      {!isEditing && <ImportPanel onImported={fillFromImport} />}

      <form className="form" onSubmit={handleSubmit}>
        <div className="field-row">
          <label className="field field--grow" htmlFor="recipe-title">
            <span>Recipe name</span>
            <input id="recipe-title" required value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className="field field--small" htmlFor="recipe-servings">
            <span>Serves</span>
            <input id="recipe-servings" inputMode="numeric" value={servings} onChange={(event) => setServings(event.target.value)} />
          </label>
        </div>

        <section className="card">
          <div className="card__header">
            <h2>Ingredients</h2>
            <button type="button" className="link-button" onClick={() => setShowPaste(!showPaste)}>
              {showPaste ? "Cancel paste" : "Paste a list instead"}
            </button>
          </div>

          {showPaste && (
            <div className="details-box">
              <label className="field" htmlFor="recipe-paste">
                <span>One ingredient per line, like "2 cups flour"</span>
                <textarea id="recipe-paste" rows={6} value={pasteText} onChange={(event) => setPasteText(event.target.value)} />
              </label>
              <button type="button" className="button button--small" onClick={handlePasteConvert}>
                Turn into rows
              </button>
            </div>
          )}

          <div className="ingredient-rows">
            {rows.map((row, index) => (
              <div key={index} className="ingredient-row">
                <input
                  className="ingredient-row__qty"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  placeholder="Qty"
                  value={row.quantity}
                  onChange={(event) => updateRow(index, "quantity", event.target.value)}
                  aria-label="Quantity"
                />
                <UnitSelect
                  className="ingredient-row__unit"
                  allowBlank
                  value={row.unit}
                  onChange={(value) => updateRow(index, "unit", value)}
                  aria-label="Unit"
                />
                <input
                  className="ingredient-row__name"
                  placeholder="Ingredient (e.g. chicken breast)"
                  value={row.name}
                  onChange={(event) => updateRow(index, "name", event.target.value)}
                  aria-label="Ingredient name"
                />
                <button type="button" className="icon-button" onClick={() => removeRow(index)} aria-label="Remove row">
                  <Icon name="x" size={18} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="button button--small" onClick={addRow}>
            + Add ingredient
          </button>
          <p className="muted small">Tip: use simple names like "chicken breast" or "onion" so they match your pantry.</p>
        </section>

        <label className="field" htmlFor="recipe-instructions">
          <span>Instructions</span>
          <textarea id="recipe-instructions" rows={8} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
        </label>

        <label className="field" htmlFor="recipe-notes">
          <span>Notes (optional)</span>
          <textarea id="recipe-notes" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>

        <label className="field" htmlFor="recipe-source">
          <span>Original recipe link (optional)</span>
          <input
            id="recipe-source"
            type="url"
            placeholder="https://…"
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
          />
        </label>

        {error && <p className="error-text">{error}</p>}

        <div className="form__actions">
          <Link to="/recipes" className="button">
            Cancel
          </Link>
          <button type="submit" className="button button--primary" disabled={saving || !title.trim()}>
            {saving ? "Saving…" : "Save recipe"}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * The "Import" box at the top of a new recipe.
 *   - "Paste a recipe": any recipe text; the AI sorts it into the form.
 *   - "From a link" (Firebase version): the server reads the recipe from the page.
 */
function ImportPanel({ onImported }) {
  const [mode, setMode] = useState(null); // null | "text" | "link"
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!backend.features.aiScan && !backend.features.recipeUrlImport) return null;

  async function run(task) {
    setBusy(true);
    setError("");
    try {
      await task();
      setMode(null);
      setText("");
      setUrl("");
    } catch (err) {
      console.error(err);
      setError(err.message || "That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function importText() {
    run(async () => {
      const recipe = await readRecipeText(text);
      if (!recipe.ingredients.length && !recipe.title) throw new Error("No recipe was found in that text.");
      onImported(recipe);
    });
  }

  function importLink() {
    run(async () => {
      const found = await importRecipeFromUrl(url.trim());
      onImported({
        ...found,
        ingredients: found.ingredientLines.map(parseIngredientLine).map((ingredient) => ({
          quantity: ingredient.quantity ?? "",
          unit: ingredient.unit,
          name: ingredient.name,
        })),
      });
    });
  }

  return (
    <section className="card import-panel">
      <div className="card__header">
        <h2>Import</h2>
        <div className="import-panel__buttons">
          {backend.features.aiScan && (
            <button type="button" className={`tab ${mode === "text" ? "tab--active" : ""}`} onClick={() => setMode(mode === "text" ? null : "text")}>
              Paste a recipe
            </button>
          )}
          {backend.features.recipeUrlImport && (
            <button type="button" className={`tab ${mode === "link" ? "tab--active" : ""}`} onClick={() => setMode(mode === "link" ? null : "link")}>
              From a link
            </button>
          )}
        </div>
      </div>

      {mode === null && <p className="muted small">Fill this form in from a recipe you already have, or type it in below.</p>}

      {mode === "text" && (
        <div className="form">
          <label className="field" htmlFor="import-text">
            <span>Paste the whole recipe: title, ingredients and steps</span>
            <textarea id="import-text" rows={8} value={text} onChange={(event) => setText(event.target.value)} />
          </label>
          <div>
            <button type="button" className="button button--primary button--small" disabled={busy || text.trim().length < 20} onClick={importText}>
              {busy ? "Reading…" : "Fill in the form"}
            </button>
          </div>
        </div>
      )}

      {mode === "link" && (
        <div className="form">
          <label className="field" htmlFor="import-url">
            <span>Recipe web address</span>
            <input id="import-url" type="url" placeholder="https://www.example.com/best-lasagna" value={url} onChange={(event) => setUrl(event.target.value)} />
          </label>
          <div>
            <button type="button" className="button button--primary button--small" disabled={busy || !/^https?:\/\//.test(url.trim())} onClick={importLink}>
              {busy ? "Reading the page…" : "Import"}
            </button>
          </div>
          <p className="muted small">Works with most recipe blogs. The link is saved so you can always open the original.</p>
        </div>
      )}

      {error && <p className="error-text">{error}</p>}
    </section>
  );
}
