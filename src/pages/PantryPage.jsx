// ------------------------------------------------------------------
// The Pantry page: everything in the house, grouped by category.
// Tap an item to see its packages; "+ Add food" to add more.
// ------------------------------------------------------------------
import { useState } from "react";
import { useData } from "../context/DataContext";
import { useToast } from "../context/FeedbackContext";
import { CATEGORY_ICONS, groupByCategory } from "../lib/categories.js";
import { loadSampleKitchen } from "../services/accountService";
import AddFoodChooser from "../components/AddFoodChooser";
import AddPantryItemModal from "../components/AddPantryItemModal";
import PantryGroupModal from "../components/PantryGroupModal";
import Icon from "../components/Icon";

export default function PantryPage() {
  const { uid, pantryGroups, loading } = useData();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [openPanel, setOpenPanel] = useState(null); // null | "chooser" | "type" | "barcode"
  const [openGroupKey, setOpenGroupKey] = useState(null);
  const [loadingSample, setLoadingSample] = useState(false);

  // Filter by the search box, then split into category sections.
  const visibleGroups = pantryGroups.filter((group) => group.name.toLowerCase().includes(search.trim().toLowerCase()));
  const sections = groupByCategory(visibleGroups);

  // Look the open group up fresh each time, so the details show live
  // amounts. If every package is removed, it's gone and the details close.
  const openGroup = pantryGroups.find((group) => group.key === openGroupKey);

  async function handleLoadSample() {
    setLoadingSample(true);
    try {
      await loadSampleKitchen(uid);
      toast("Sample kitchen added. Remove it any time in Settings.");
    } catch (error) {
      toast(error.message, { error: true });
    } finally {
      setLoadingSample(false);
    }
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Pantry</h1>
          <p className="muted">
            {pantryGroups.length} {pantryGroups.length === 1 ? "item" : "items"} in your kitchen
          </p>
        </div>
        <button className="button button--primary" onClick={() => setOpenPanel("chooser")}>
          + Add food
        </button>
      </header>

      {pantryGroups.length > 0 && (
        <input
          className="search-input"
          type="search"
          placeholder="Search your pantry…"
          aria-label="Search your pantry"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      )}

      {loading && <p className="muted">Loading…</p>}

      {!loading && pantryGroups.length === 0 && (
        <div className="empty-state">
          <div className="empty-state__icon"><Icon name="basket" size={40} /></div>
          <h2>Your pantry is empty</h2>
          <p>Scan a receipt or add what's in your fridge and cupboards to start getting recipe ideas.</p>
          <div className="action-bar action-bar--center">
            <button className="button button--primary" onClick={() => setOpenPanel("chooser")}>
              Add your first item
            </button>
            <button className="button" onClick={handleLoadSample} disabled={loadingSample}>
              {loadingSample ? "Adding…" : "Try a sample kitchen"}
            </button>
          </div>
        </div>
      )}

      {!loading && pantryGroups.length > 0 && sections.length === 0 && <p className="muted">Nothing matches "{search}".</p>}

      {sections.map((section) => (
        <section key={section.category} className="list-section">
          <h2 className="list-section__title">
            <Icon name={CATEGORY_ICONS[section.category]} size={18} /> {section.category}
          </h2>
          <ul className="row-list">
            {section.items.map((group) => (
              <li key={group.key}>
                <button className="row" onClick={() => setOpenGroupKey(group.key)}>
                  <span className="row__main">
                    <span className="row__title">{group.name}</span>
                    {group.packages.length > 1 && <span className="row__subtitle">{group.packages.length} packages</span>}
                  </span>
                  <span className="row__amount">{group.totalText}</span>
                  <span className="row__chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {openPanel === "chooser" && (
        <AddFoodChooser
          onClose={() => setOpenPanel(null)}
          onTypeIn={() => setOpenPanel("type")}
          onBarcode={() => setOpenPanel("barcode")}
        />
      )}
      {(openPanel === "type" || openPanel === "barcode") && (
        <AddPantryItemModal startWithBarcode={openPanel === "barcode"} onClose={() => setOpenPanel(null)} />
      )}
      {openGroup && <PantryGroupModal group={openGroup} onClose={() => setOpenGroupKey(null)} />}
    </div>
  );
}
