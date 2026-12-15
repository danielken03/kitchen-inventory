// ------------------------------------------------------------------
// Pinterest sends the user back here after they approve (or cancel)
// the connection. The URL looks like:
//   /pinterest/callback?code=abc123&state=xyz789
//
// We pass the code to our Cloud Function, which finishes the connection,
// then send the user to Settings.
// ------------------------------------------------------------------
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { finishPinterestConnect } from "../services/pinterestService";
import Icon from "../components/Icon";

export default function PinterestCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");

  // React (in development) runs effects twice on purpose to catch bugs.
  // The one-time code only works once, so this flag makes sure we only send it once.
  const alreadyStarted = useRef(false);

  useEffect(() => {
    if (alreadyStarted.current) return;
    alreadyStarted.current = true;

    const code = searchParams.get("code");
    const state = searchParams.get("state");

    if (!code || !state) {
      setError("Pinterest didn't finish connecting. You may have cancelled; you can try again from Settings.");
      return;
    }

    finishPinterestConnect(code, state)
      .then(() => navigate("/settings", { replace: true }))
      .catch((err) => {
        console.error(err);
        setError(err.message || "Something went wrong talking to Pinterest. Please try again.");
      });
  }, [searchParams, navigate]);

  return (
    <div className="empty-state">
      {error ? (
        <>
          <div className="empty-state__icon"><Icon name="sad" size={40} /></div>
          <h2>Couldn't connect Pinterest</h2>
          <p>{error}</p>
          <Link to="/settings" className="button">
            Back to Settings
          </Link>
        </>
      ) : (
        <>
          <div className="empty-state__icon"><Icon name="pin" size={40} /></div>
          <h2>Connecting your Pinterest…</h2>
        </>
      )}
    </div>
  );
}
