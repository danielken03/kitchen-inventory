// ------------------------------------------------------------------
// Keeps the screen from dimming or locking while a page is open.
//
//   useWakeLock(true)   // e.g. on the recipe page, while cooking
//
// Uses the browser's Screen Wake Lock (iPhone Safari 16.4+, Chrome,
// Edge). Browsers drop the lock when you switch apps, so it's asked
// for again when you come back. Does nothing where it isn't supported.
// ------------------------------------------------------------------
import { useEffect } from "react";

export function useWakeLock(enabled) {
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return undefined;
    let lock = null;
    let stopped = false;

    async function request() {
      try {
        if (document.visibilityState === "visible" && !stopped) lock = await navigator.wakeLock.request("screen");
      } catch {
        // Low battery mode or similar can refuse it; the screen just dims normally.
      }
    }
    function onVisibility() {
      if (document.visibilityState === "visible") request();
    }

    request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibility);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
}
