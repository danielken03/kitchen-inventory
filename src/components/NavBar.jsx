// ------------------------------------------------------------------
// The navigation bar. On phones it sits at the bottom of the screen
// (easy to reach with your thumb); on bigger screens it's at the top.
// The layout switch is handled in styles.css.
// ------------------------------------------------------------------
import { NavLink } from "react-router-dom";
import { APP_NAME } from "../appConfig";
import { useData } from "../context/DataContext";
import Icon from "./Icon";

const LINKS = [
  { to: "/pantry", icon: "fridge", label: "Pantry" },
  { to: "/recipes", icon: "chefHat", label: "Recipes" },
  { to: "/shopping", icon: "cart", label: "Shopping" },
  { to: "/settings", icon: "settings", label: "Settings" },
];

export default function NavBar() {
  const { shoppingList } = useData();
  const itemsToBuy = shoppingList.filter((item) => !item.checked).length;

  return (
    <nav className="navbar">
      <div className="navbar__brand">{APP_NAME}</div>
      <div className="navbar__links">
        {LINKS.map((link) => (
          // NavLink adds the "active" class automatically when you're on that page.
          <NavLink key={link.to} to={link.to} className="navbar__link">
            <Icon name={link.icon} className="navbar__icon" />
            <span>{link.label}</span>
            {link.to === "/shopping" && itemsToBuy > 0 && (
              <span className="navbar__badge">{itemsToBuy}</span>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
