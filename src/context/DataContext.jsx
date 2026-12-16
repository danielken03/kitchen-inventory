// ------------------------------------------------------------------
// Loads ALL of the signed-in user's data once and shares it with every
// page. Pages call useData() to read; to change data they call the
// functions in src/services/.
//
// It also does the "thinking" that several pages need:
//   - groups pantry packages by ingredient
//   - turns your recipes and Pinterest pins into one common shape
//   - checks every recipe against the pantry
// ------------------------------------------------------------------
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import backend from "@backend";
import { useAuth } from "./AuthContext";
import { groupPantryItems } from "../lib/pantryGroups.js";
import { manualRecipeToCommon, pinToCommon } from "../lib/recipes.js";
import { matchRecipe } from "../lib/matching.js";
import { buildCorrectionMap } from "../lib/receiptCorrections.js";

const COLLECTIONS = ["pantry", "recipes", "staples", "shoppingList", "pinterestPins", "receiptCorrections"];
const SLOW_CONNECTION_MS = 10000;

const DataContext = createContext(null);

/**
 * Keeps a live copy of one of the user's collections.
 * Returns { items, loaded, error }.
 */
function useLiveCollection(uid, name) {
  const [state, setState] = useState({ items: [], loaded: false, error: null });

  useEffect(() => {
    if (!uid) return undefined;
    setState({ items: [], loaded: false, error: null });

    // Subscribe ONCE per user + collection. The backend calls us back with
    // the full list every time anything in it changes.
    return backend.watchCollection(
      uid,
      name,
      (items) => setState({ items, loaded: true, error: null }),
      (error) => {
        console.error(`Couldn't load ${name}:`, error);
        setState((current) => ({ ...current, loaded: true, error }));
      }
    );
  }, [uid, name]);

  return state;
}

export function DataProvider({ children }) {
  const { user } = useAuth();
  const uid = user?.uid;

  const pantry = useLiveCollection(uid, "pantry");
  const recipes = useLiveCollection(uid, "recipes");
  const staples = useLiveCollection(uid, "staples");
  const shoppingList = useLiveCollection(uid, "shoppingList");
  const pinterestPins = useLiveCollection(uid, "pinterestPins");
  const receiptCorrections = useLiveCollection(uid, "receiptCorrections"); // this person's receipt fixes

  // The profile holds settings like the Pinterest connection status.
  const [profile, setProfile] = useState({});
  useEffect(() => (uid ? backend.watchProfile(uid, (data) => setProfile(data || {})) : undefined), [uid]);

  // If data hasn't arrived after 10 seconds, tell the user instead of
  // showing "Loading…" forever.
  const [slow, setSlow] = useState(false);
  const allLoaded = [pantry, recipes, staples, shoppingList].every((c) => c.loaded);
  useEffect(() => {
    if (allLoaded) {
      setSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setSlow(true), SLOW_CONNECTION_MS);
    return () => clearTimeout(timer);
  }, [allLoaded]);

  // useMemo = only redo this work when the data above actually changes.
  const value = useMemo(() => {
    const pantryGroups = groupPantryItems(pantry.items);
    const stapleKeys = staples.items.map((staple) => staple.ingredientKey);

    const allRecipes = [
      ...recipes.items.map(manualRecipeToCommon),
      // Pins removed in the app are kept (marked hidden) so the next sync doesn't bring them back.
      ...pinterestPins.items.filter((pin) => !pin.hidden).map(pinToCommon),
    ].map((recipe) => ({
      ...recipe,
      match: matchRecipe(recipe, pantryGroups, stapleKeys),
    }));

    const loadError = [pantry, recipes, staples, shoppingList].find((c) => c.error)?.error || null;

    return {
      uid,
      profile,
      pantryItems: pantry.items,
      pantryGroups,
      staples: staples.items,
      stapleKeys,
      shoppingList: shoppingList.items,
      recipes: allRecipes,
      // Starter list + this person's own receipt fixes, ready for scanning.
      receiptCorrections: receiptCorrections.items,
      correctionMap: buildCorrectionMap(receiptCorrections.items),
      // Raw lists, used by "remove sample data" and "clear everything".
      rawCollections: {
        pantry: pantry.items,
        recipes: recipes.items,
        staples: staples.items,
        shoppingList: shoppingList.items,
        pinterestPins: pinterestPins.items,
        receiptCorrections: receiptCorrections.items,
      },
      loading: !allLoaded,
      slow,
      loadError,
    };
  }, [uid, profile, pantry, recipes, staples, shoppingList, pinterestPins, receiptCorrections, allLoaded, slow]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  return useContext(DataContext);
}

export { COLLECTIONS };
