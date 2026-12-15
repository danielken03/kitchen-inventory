// ------------------------------------------------------------------
// Draws one outline icon by name.
//
//   <Icon name="fridge" />              -> 24px, the color of the text around it
//   <Icon name="cart" size={18} />      -> smaller
//
// The drawings live in src/lib/iconPaths.js. Because the icon uses
// "currentColor", it takes the color of its parent, so an active tab's
// icon turns green automatically when the tab's text does.
// ------------------------------------------------------------------
import { ICON_PATHS } from "../lib/iconPaths.js";

export default function Icon({ name, size = 24, strokeWidth = 1.75, className = "", label }) {
  const paths = ICON_PATHS[name];
  if (!paths) {
    console.warn(`No icon named "${name}" in src/lib/iconPaths.js`);
    return null;
  }

  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      // Decorative by default; pass `label` when the icon is the only thing explaining a button.
      aria-hidden={label ? undefined : "true"}
      role={label ? "img" : undefined}
      aria-label={label}
      focusable="false"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
