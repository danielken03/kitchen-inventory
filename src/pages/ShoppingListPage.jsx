// ------------------------------------------------------------------
// The shopping list.
//
// Design ideas borrowed from easy grocery apps:
//   - big rows that are easy to tap in a store aisle
//   - items grouped by store section (Produce, Dairy, ...)
//   - tap the circle to check something off; it moves to "In your cart"
//   - simple − / + buttons for quantity
//
// When you get home, the app points you to "Scan a receipt", which adds
// what you bought to the pantry with real amounts. (It used to move
// checked items straight in, but the list doesn't know amounts.)
// ------------------------------------------------------------------
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useData } from "../context/DataContext";
import {
  addShoppingItem,
  changeShoppingQuantity,
  clearCheckedItems,
  deleteShoppingItem,
  toggleShoppingItem,
} from "../services/shoppingService";
import { CATEGORY_ICONS, groupByCategory } from "../lib/categories.js";
import { readPreferences } from "../lib/preferences.js";
import Icon from "../components/Icon";

export default function ShoppingListPage() {
  const { uid, shoppingList, profile } = useData();
  const byAisle = readPreferences(profile).shoppingOrder !== "az"; // Settings → Preferences
  const [newItemName, setNewItemName] = useState("");
  const navigate = useNavigate();

  const toBuy = shoppingList
    .filter((item) => !item.checked)
    .sort((a, b) => a.name.localeCompare(b.name));
  const inCart = shoppingList.filter((item) => item.checked);
  // Store sections (Produce, Dairy, ...) or one A-to-Z list.
  const sections = byAisle ? groupByCategory(toBuy) : toBuy.length ? [{ category: null, items: toBuy }] : [];

  async function handleAdd(event) {
    event.preventDefault();
    if (!newItemName.trim()) return;
    await addShoppingItem(uid, { name: newItemName });
    setNewItemName("");
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Shopping list</h1>
          <p className="muted">
            {toBuy.length} to buy{inCart.length > 0 && ` · ${inCart.length} in cart`}
          </p>
        </div>
      </header>

      <form className="add-bar" onSubmit={handleAdd}>
        <input
          placeholder="Add an item…"
          value={newItemName}
          onChange={(event) => setNewItemName(event.target.value)}
          aria-label="New shopping list item"
        />
        <button className="button button--primary" type="submit" disabled={!newItemName.trim()}>
          Add
        </button>
      </form>

      {shoppingList.length === 0 && (
        <div className="empty-state">
          <div className="empty-state__icon"><Icon name="cart" size={40} /></div>
          <h2>Your list is empty</h2>
          <p>Add items above, or tap "Add missing to list" on any recipe.</p>
        </div>
      )}

      {sections.map((section) => (
        <section key={section.category || "all"} className="list-section">
          {section.category && (
            <h2 className="list-section__title">
              <Icon name={CATEGORY_ICONS[section.category]} size={18} /> {section.category}
            </h2>
          )}
          <ul className="row-list">
            {section.items.map((item) => (
              <ShoppingRow key={item.id} uid={uid} item={item} />
            ))}
          </ul>
        </section>
      ))}

      {inCart.length > 0 && (
        <section className="list-section">
          <h2 className="list-section__title"><Icon name="check" size={18} /> In your cart</h2>
          <ul className="row-list">
            {inCart.map((item) => (
              <ShoppingRow key={item.id} uid={uid} item={item} />
            ))}
          </ul>
          <div className="home-prompt">
            <p className="home-prompt__title">Home from the store?</p>
            <p className="muted small">Scan your receipt to add what you bought to your pantry, with the right amounts.</p>
            <div className="action-bar">
              <button className="button button--primary" onClick={() => navigate("/scan/receipt")}>
                <Icon name="receipt" size={18} /> Scan receipt
              </button>
              <button className="button" onClick={() => clearCheckedItems(uid, shoppingList)}>
                Clear checked
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

/** One row on the list: check circle, name, quantity buttons, delete. */
function ShoppingRow({ uid, item }) {
  return (
    <li className={`shop-row ${item.checked ? "shop-row--checked" : ""}`}>
      <button
        className="check-circle"
        onClick={() => toggleShoppingItem(uid, item)}
        aria-label={item.checked ? `Uncheck ${item.name}` : `Check off ${item.name}`}
      >
        {item.checked ? <Icon name="check" size={16} strokeWidth={2.5} /> : null}
      </button>

      <span className="shop-row__name">{item.name}</span>

      {!item.checked && (
        <span className="stepper">
          <button onClick={() => changeShoppingQuantity(uid, item, -1)} aria-label="Less">
            −
          </button>
          <span className="stepper__value">
            {item.quantity}
            {item.unit && item.unit !== "count" ? ` ${item.unit}` : ""}
          </span>
          <button onClick={() => changeShoppingQuantity(uid, item, 1)} aria-label="More">
            +
          </button>
        </span>
      )}

      <button className="icon-button" onClick={() => deleteShoppingItem(uid, item.id)} aria-label={`Delete ${item.name}`}>
        <Icon name="x" size={18} />
      </button>
    </li>
  );
}
