// ------------------------------------------------------------------
// A banner at the top of every page when your data can't be loaded,
// or is taking unusually long. Without it, a lost connection would
// just look like an empty pantry.
// ------------------------------------------------------------------
import { useData } from "../context/DataContext";

export default function ConnectionNotice() {
  const { loadError, slow, loading } = useData();

  if (loadError) {
    return (
      <div className="notice notice--error" role="alert">
        Your saved data couldn't be loaded. Check your connection and reload the page.
      </div>
    );
  }
  if (loading && slow) {
    return <div className="notice">Still connecting to your saved data…</div>;
  }
  return null;
}
