// A dropdown for picking a unit (lb, cup, count, ...). Used in several forms.
// Shows US units, metric units or all of them, per Settings → Preferences → Units.
import { unitOptionsFor } from "../lib/units.js";
import { useData } from "../context/DataContext";
import { readPreferences } from "../lib/preferences.js";

export default function UnitSelect({ value, onChange, allowBlank = false, ...rest }) {
  const { profile } = useData();
  const options = unitOptionsFor(readPreferences(profile).units, value);
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} {...rest}>
      {allowBlank && <option value="">(no unit)</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
