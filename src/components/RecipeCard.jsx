// ------------------------------------------------------------------
// One recipe tile in the recipe lists.
//
// The badge tells you where you stand:
//   green  "Ready to cook"        -> you have everything
//   red    "Missing 2: ..."       -> still clickable, just missing a few things
//   grey   whole card greyed out  -> we couldn't read the ingredients
//                                     (Pinterest blog without recipe data)
// ------------------------------------------------------------------
import { Link } from "react-router-dom";
import Icon from "./Icon";

// In Select mode (Recipes page → Select), tapping a card ticks it instead
// of opening it: pass selecting, selected and onToggle.
export default function RecipeCard({ recipe, selecting = false, selected = false, onToggle }) {
  const { match } = recipe;
  const isUnreadable = match.status === "unreadable";
  const className = `recipe-card ${isUnreadable ? "recipe-card--unreadable" : ""}`;

  if (selecting) {
    return (
      <button
        type="button"
        className={`${className} recipe-card--selectable ${selected ? "recipe-card--selected" : ""}`}
        aria-pressed={selected}
        onClick={onToggle}
      >
        <span className="recipe-card__check" aria-hidden="true">
          {selected && <Icon name="check" size={16} strokeWidth={3} />}
        </span>
        <CardContents recipe={recipe} match={match} />
      </button>
    );
  }

  return (
    <Link to={`/recipes/${recipe.source}/${recipe.id}`} className={className}>
      <CardContents recipe={recipe} match={match} />
    </Link>
  );
}

/** The picture, source line, title and badge (same in both modes). */
function CardContents({ recipe, match }) {
  return (
    <>
      <div className="recipe-card__image">
        {recipe.imageUrl ? (
          <img src={recipe.imageUrl} alt="" loading="lazy" />
        ) : (
          <Icon name={recipe.source === "manual" ? "notebook" : "pin"} size={32} />
        )}
      </div>

      <div className="recipe-card__body">
        <div className="recipe-card__source">
          {recipe.source === "manual"
            ? recipe.isSample
              ? "Example recipe"
              : "My recipe"
            : `Pinterest${recipe.boardName ? ` · ${recipe.boardName}` : ""}`}
        </div>
        <h3 className="recipe-card__title">{recipe.title}</h3>
        <MatchBadge match={match} />
      </div>
    </>
  );
}

function MatchBadge({ match }) {
  if (match.status === "ready") {
    return <span className="badge badge--ready"><Icon name="check" size={14} strokeWidth={2.5} /> Ready to cook</span>;
  }

  if (match.status === "missing") {
    // Show the first two missing ingredients by name, then "+ X more".
    const names = match.missing.map((ingredient) => ingredient.name.toLowerCase());
    const preview = names.slice(0, 2).join(", ");
    const extra = names.length > 2 ? ` +${names.length - 2} more` : "";
    return (
      <span className="badge badge--missing">
        Missing {names.length}: {preview}
        {extra}
      </span>
    );
  }

  return <span className="badge badge--unreadable">Recipe on blog — tap to view</span>;
}
