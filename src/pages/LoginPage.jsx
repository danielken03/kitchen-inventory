// ------------------------------------------------------------------
// The sign-in page, shown when nobody is signed in.
//
// Firebase version: a "Sign in with Google" button.
// Hosted copy: there's no button, because you're signed in through
// claude.ai. If you see this page there, you're not signed in.
// ------------------------------------------------------------------
import { useState } from "react";
import backend from "@backend";
import { useAuth } from "../context/AuthContext";
import { APP_NAME } from "../appConfig";
import Icon from "../components/Icon";

export default function LoginPage() {
  const { signIn } = useAuth();
  const [error, setError] = useState("");

  async function handleSignIn() {
    setError("");
    try {
      await signIn();
    } catch (err) {
      // Closing the popup isn't really an error, so don't show a message for it.
      if (err.code !== "auth/popup-closed-by-user") {
        setError("Sign-in didn't work. Please try again.");
        console.error(err);
      }
    }
  }

  return (
    <div className="center-screen login">
      <div className="login__card">
        <div className="login__mark" aria-hidden="true">
          <span><Icon name="carrot" size={26} /></span>
          <span><Icon name="cheese" size={26} /></span>
          <span><Icon name="lemon" size={26} /></span>
        </div>
        <h1>{APP_NAME}</h1>
        <p className="login__tagline">Know what's in your kitchen, and what you can cook with it tonight.</p>

        {backend.features.googleSignIn ? (
          <button className="button button--primary button--large" onClick={handleSignIn}>
            Sign in with Google
          </button>
        ) : (
          <p className="notice">
            Sign in to claude.ai and open this page again. Your kitchen is saved to your Claude account.
          </p>
        )}
        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}
