// A dropdown for picking a unit (lb, cup, count, ...). Used in several forms.
import { UNIT_OPTIONS } from "../lib/units.js";

export default function UnitSelect({ value, onChange, allowBlank = false, ...rest }) {
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} {...rest}>
      {allowBlank && <option value="">(no unit)</option>}
      {UNIT_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
