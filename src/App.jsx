// ------------------------------------------------------------------
// The top of the app. Decides what to show:
//   - a setup message if Firebase isn't configured yet
//   - the sign-in page if nobody is signed in
//   - otherwise the navigation bar + the page for the current address
// ------------------------------------------------------------------
import { Navigate, Route, Routes } from "react-router-dom";
import backend from "@backend";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { DataProvider } from "./context/DataContext";
import { FeedbackProvider } from "./context/FeedbackContext";
import NavBar from "./components/NavBar";
import ConnectionNotice from "./components/ConnectionNotice";
import LoginPage from "./pages/LoginPage";
import PantryPage from "./pages/PantryPage";
import ScanPage from "./pages/ScanPage";
import RecipesPage from "./pages/RecipesPage";
import RecipeDetailPage from "./pages/RecipeDetailPage";
import RecipeFormPage from "./pages/RecipeFormPage";
import ShoppingListPage from "./pages/ShoppingListPage";
import SettingsPage from "./pages/SettingsPage";
import PreferencesPage from "./pages/PreferencesPage";
import PinterestCallbackPage from "./pages/PinterestCallbackPage";

export default function App() {
  if (!backend.isConfigured) {
    return <SetupNeeded />;
  }

  return (
    <AuthProvider>
      <FeedbackProvider>
        <SignedInApp />
      </FeedbackProvider>
    </AuthProvider>
  );
}

function SignedInApp() {
  const { user, loading } = useAuth();

  if (loading) return <div className="loading-screen">Loading…</div>;
  if (!user) return <LoginPage />;

  return (
    <DataProvider>
      <div className="app-shell">
        <NavBar />
        <main className="page">
          <ConnectionNotice />
          {/* Each <Route> says: "at this address, show this page". */}
          <Routes>
            <Route path="/" element={<Navigate to="/pantry" replace />} />
            <Route path="/pantry" element={<PantryPage />} />
            <Route path="/scan/:mode" element={<ScanPage />} />
            <Route path="/recipes" element={<RecipesPage />} />
            <Route path="/recipes/new" element={<RecipeFormPage />} />
            <Route path="/recipes/manual/:id/edit" element={<RecipeFormPage />} />
            <Route path="/recipes/:source/:id" element={<RecipeDetailPage />} />
            <Route path="/shopping" element={<ShoppingListPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/settings/preferences" element={<PreferencesPage />} />
            {backend.features.pinterest && (
              <Route path="/pinterest/callback" element={<PinterestCallbackPage />} />
            )}
            <Route path="*" element={<Navigate to="/pantry" replace />} />
          </Routes>
        </main>
      </div>
    </DataProvider>
  );
}

/** Shown on first run, before .env.local has the Firebase settings. */
function SetupNeeded() {
  return (
    <div className="center-screen">
      <div className="card setup-card">
        <h1>Almost there</h1>
        <p>The app needs your Firebase settings before it can run.</p>
        <ol>
          <li>
            Copy <code>.env.example</code> to a new file named <code>.env.local</code>.
          </li>
          <li>Paste in the values from your Firebase project settings.</li>
          <li>
            Stop the dev server (Ctrl + C) and run <code>npm run dev</code> again.
          </li>
        </ol>
        <p className="muted">Full steps: docs/01-setup.md</p>
      </div>
    </div>
  );
}
