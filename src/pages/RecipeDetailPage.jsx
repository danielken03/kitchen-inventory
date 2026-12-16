// ------------------------------------------------------------------
// One recipe, with every ingredient marked:
//   ✓ green  -> in your pantry
//   ✗ red    -> missing
//   • grey   -> on your "always have" list
//
// Your own recipes show the full instructions here. Pinterest recipes
// link out to the blog for the full recipe, so the blogger still gets
// the visit.
// ------------------------------------------------------------------
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useData } from "../context/DataContext";
import { useConfirm, useToast } from "../context/FeedbackContext";
import { deleteRecipe } from "../services/recipeService";
import { addIngredientsToList } from "../services/shoppingService";
import { siteNameFromLink } from "../lib/recipes.js";
import FinishCookingModal from "../components/FinishCookingModal";
import Icon from "../components/Icon";
import { readPreferences } from "../lib/preferences.js";
import { useWakeLock } from "../lib/useWakeLock.js";

export default function RecipeDetailPage() {
  const { source, id } = useParams(); // from the address: /recipes/:source/:id
  const navigate = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const { uid, recipes, shoppingList, profile } = useData();
  const [showFinish, setShowFinish] = useState(false);

  const recipe = recipes.find((r) => r.source === source && r.id === id);

  // Settings → Preferences → "Keep screen awake on recipes".
  useWakeLock(Boolean(recipe) && readPreferences(profile).keepAwake);

  if (!recipe) {
    return (
      <div className="empty-state">
        <h2>Recipe not found</h2>
        <Link to="/recipes" className="button">
          Back to recipes
        </Link>
      </div>
    );
  }

  const { match } = recipe;
  const isPinterest = recipe.source === "pinterest";

  async function handleAddMissing() {
    const added = await addIngredientsToList(uid, match.missing, shoppingList);
    toast(
      added === 0
        ? "Those are already on your shopping list."
        : `Added ${added} ${added === 1 ? "item" : "items"} to your shopping list.`
    );
  }

  async function handleDelete() {
    const ok = await confirm({
      title: "Delete this recipe?",
      message: `"${recipe.title}" will be removed from your recipes.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    await deleteRecipe(uid, recipe.id);
    toast("Recipe deleted");
    navigate("/recipes");
  }

  /** For a pin we couldn't read: start a recipe of your own with its title and link. */
  function handleTypeIngredients() {
    navigate("/recipes/new", {
      state: { draft: { title: recipe.title, imageUrl: recipe.imageUrl || "", sourceUrl: recipe.link || "" } },
    });
  }

  return (
    <div className="recipe-detail">
      <Link to="/recipes" className="back-link">
        ‹ Recipes
      </Link>

      {recipe.imageUrl && <img className="recipe-detail__image" src={recipe.imageUrl} alt="" />}

      <div className="recipe-card__source">
        {isPinterest ? `From Pinterest${recipe.boardName ? ` · ${recipe.boardName}` : ""}` : recipe.isSample ? "Example recipe" : "My recipe"}
        {recipe.servings && ` · Serves ${recipe.servings}`}
      </div>
      <h1>{recipe.title}</h1>

      {/* The red warning: shown when ingredients are missing. */}
      {match.status === "missing" && (
        <div className="alert alert--missing" role="status">
          <strong>You don't have all the ingredients for this recipe!</strong>
          <span>
            Missing {match.missing.length} of {match.total}. You can still make it if you're okay skipping something.
          </span>
        </div>
      )}
      {match.status === "ready" && (
        <div className="alert alert--ready" role="status">
          <strong>You have everything you need.</strong>
        </div>
      )}
      {match.status === "unreadable" && (
        <div className="alert alert--unreadable">
          We couldn't read the ingredient list from this blog, so we can't check it against your pantry. Open the recipe
          to see what you need, or type the ingredients in yourself.
        </div>
      )}

      {/* Main actions */}
      <div className="action-bar">
        {recipe.link && (
          <a
            className={`button ${isPinterest ? "button--primary" : ""}`}
            href={recipe.link}
            target="_blank"
            rel="noopener noreferrer"
          >
            {isPinterest ? "View full recipe" : "Original recipe"} on {siteNameFromLink(recipe.link)} ↗
          </a>
        )}
        {match.status !== "unreadable" && (
          <button className={`button ${isPinterest ? "" : "button--primary"}`} onClick={() => setShowFinish(true)}>
            <Icon name="check" size={18} /> Finished cooking
          </button>
        )}
        {match.missing.length > 0 && (
          <button className="button" onClick={handleAddMissing}>
            <Icon name="cart" size={18} /> Add missing to list
          </button>
        )}
        {match.status === "unreadable" && (
          <button className="button" onClick={handleTypeIngredients}>
            <Icon name="pencil" size={18} /> Type the ingredients in
          </button>
        )}
      </div>

      {/* Ingredient checklist */}
      {match.details.length > 0 && (
        <section className="card">
          <h2>Ingredients</h2>
          <ul className="ingredient-list">
            {match.details.map((detail, index) => (
              <li key={index} className={`ingredient ingredient--${detail.state}`}>
                <span className="ingredient__mark" aria-hidden="true">
                  {detail.state === "have" ? <Icon name="check" size={16} strokeWidth={2.5} /> : detail.state === "missing" ? <Icon name="x" size={16} strokeWidth={2.5} /> : "•"}
                </span>
                <span className="ingredient__text">
                  {detail.ingredient.original || detail.ingredient.name}
                  {detail.state === "have" && <span className="ingredient__note">You have {detail.group.totalText}</span>}
                  {detail.state === "missing" && <span className="ingredient__note">Missing</span>}
                  {detail.state === "staple" && <span className="ingredient__note">Always have</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Your own recipes: full instructions */}
      {!isPinterest && recipe.instructions && (
        <section className="card">
          <h2>Instructions</h2>
          <p className="preserve-lines">{recipe.instructions}</p>
        </section>
      )}
      {!isPinterest && recipe.notes && (
        <section className="card">
          <h2>Notes</h2>
          <p className="preserve-lines">{recipe.notes}</p>
        </section>
      )}

      {!isPinterest && (
        <div className="action-bar">
          <Link to={`/recipes/manual/${recipe.id}/edit`} className="button">
            Edit recipe
          </Link>
          <button className="button button--danger-outline" onClick={handleDelete}>
            Delete
          </button>
        </div>
      )}

      {showFinish && <FinishCookingModal recipe={recipe} onClose={() => setShowFinish(false)} />}
    </div>
  );
}
