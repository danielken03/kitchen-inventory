// ------------------------------------------------------------------
// Settings: your account, "always have" staples, Pinterest (Firebase
// version), and data tools (sample kitchen, clear everything).
// ------------------------------------------------------------------
import { useState } from "react";
import backend from "@backend";
import { useAuth } from "../context/AuthContext";
import { useData } from "../context/DataContext";
import { useConfirm, useToast } from "../context/FeedbackContext";
import { addStaple, removeStaple } from "../services/stapleService";
import { disconnectPinterest, startPinterestConnect, syncPinterestPins, listPinterestBoards } from "../services/pinterestService";
import { clearAllData, countSampleItems, loadSampleKitchen, removeSampleData } from "../services/accountService";
import { SUGGESTED_STAPLES } from "../appConfig";
import { correctionsAsStarterItems } from "../services/correctionService";
import { formatShortDate, normalizeName } from "../lib/text.js";
import Icon from "../components/Icon";
import { THEME_CHOICES, getThemeChoice, setThemeChoice } from "../lib/theme.js";

export default function SettingsPage() {
  const { user, signOut } = useAuth();

  return (
    <div className="settings">
      <header className="page-header">
        <h1>Settings</h1>
      </header>

      <section className="card account">
        {user.photoURL && <img className="account__photo" src={user.photoURL} alt="" referrerPolicy="no-referrer" />}
        <div className="account__info">
          <strong>{user.displayName}</strong>
          <span className="muted">{user.email || (backend.name === "hosted" ? "Signed in through claude.ai" : "")}</span>
        </div>
        {backend.features.googleSignIn && (
          <button className="button" onClick={signOut}>
            Sign out
          </button>
        )}
      </section>

      {backend.name === "hosted" && (
        <div className="notice">
          This is the <strong>test copy</strong> running on claude.ai. Pinterest, barcode lookup and importing recipes
          from a link need the full Firebase version; everything else works here.
        </div>
      )}

      <AppearanceSection />
      <StaplesSection />
      {backend.features.pinterest && <PinterestSection />}
      <DataSection />
      {backend.features.feedback && <FeedbackSection />}
      {user.isOwner && <StarterListSection />}
    </div>
  );
}

/** The "always have" list. */
function StaplesSection() {
  const { uid, staples, stapleKeys } = useData();
  const [newStaple, setNewStaple] = useState("");

  async function handleAdd(event) {
    event.preventDefault();
    await addStaple(uid, newStaple);
    setNewStaple("");
  }

  // Only suggest staples that aren't on the list yet.
  const suggestions = SUGGESTED_STAPLES.filter((name) => !stapleKeys.includes(normalizeName(name)));

  return (
    <section className="card">
      <h2>Always have</h2>
      <p className="muted">
        Ingredients you always keep around. Recipes won't say these are missing, and cooking won't subtract them. Leave
        this empty if you'd rather track everything.
      </p>

      <div className="chips">
        {staples.length === 0 && <span className="muted small">Nothing here yet.</span>}
        {[...staples]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((staple) => (
            <span key={staple.id} className="chip">
              {staple.name}
              <button onClick={() => removeStaple(uid, staple)} aria-label={`Remove ${staple.name}`}>
                <Icon name="x" size={14} strokeWidth={2.5} />
              </button>
            </span>
          ))}
      </div>

      <form className="add-bar" onSubmit={handleAdd}>
        <input
          placeholder="Add a staple, like salt"
          value={newStaple}
          onChange={(event) => setNewStaple(event.target.value)}
          aria-label="New staple"
        />
        <button className="button" type="submit" disabled={!newStaple.trim()}>
          Add
        </button>
      </form>

      {suggestions.length > 0 && (
        <div className="chips">
          <span className="muted small">Quick add:</span>
          {suggestions.map((name) => (
            <button key={name} className="chip chip--suggestion" onClick={() => addStaple(uid, name)}>
              + {name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Connect / sync / disconnect Pinterest (Firebase version only). */
function PinterestSection() {
  const { profile } = useData();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Runs a Pinterest action with a loading state and error handling.
  async function run(action) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await action();
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const [boardPicker, setBoardPicker] = useState(null); // { boards, chosen: Set } while choosing
  const boardsChosen = (profile.pinterestBoardIds || []).length > 0;

  function openBoardPicker() {
    run(async () => {
      setMessage("Loading your boards…");
      const { boards, chosenIds } = await listPinterestBoards();
      setBoardPicker({ boards, chosen: new Set(chosenIds) });
      setMessage("");
    });
  }

  function toggleBoard(id) {
    setBoardPicker((picker) => {
      const chosen = new Set(picker.chosen);
      if (chosen.has(id)) chosen.delete(id);
      else if (chosen.size < 20) chosen.add(id);
      return { ...picker, chosen };
    });
  }

  function handleSync(boardIds) {
    run(async () => {
      setMessage("Syncing… this can take a minute while recipes are read from each blog.");
      const result = await syncPinterestPins(boardIds);
      setBoardPicker(null);
      let text = `Synced ${result.pinCount} pins. Read ingredients from ${result.readCount} new recipes.`;
      if (result.remainingToRead > 0) text += ` ${result.remainingToRead} more to read; tap Sync again to keep going.`;
      setMessage(text);
    });
  }

  async function handleDisconnect() {
    const ok = await confirm({
      title: "Disconnect Pinterest?",
      message: "Your saved pins will be removed from this app. Nothing changes on Pinterest itself.",
      confirmLabel: "Disconnect",
      danger: true,
    });
    if (ok) {
      run(async () => {
        await disconnectPinterest();
        setMessage("Pinterest disconnected.");
      });
    }
  }

  return (
    <section className="card">
      <h2>Pinterest</h2>

      {profile.pinterestConnected ? (
        <>
          <p>
            Connected{profile.pinterestUsername ? ` as @${profile.pinterestUsername}` : ""}.
            {profile.pinterestLastSyncedAt && (
              <span className="muted">
                {" "}
                Last synced {formatShortDate(profile.pinterestLastSyncedAt)} · {profile.pinterestPinCount || 0} pins
              </span>
            )}
          </p>
          {boardsChosen && !boardPicker && (
            <p className="muted small">Bringing in: {(profile.pinterestBoardNames || []).join(", ") || "your chosen boards"}</p>
          )}

          {/* Pick which boards to bring in (keeps big accounts within Pinterest's limits). */}
          {boardPicker ? (
            <div className="board-picker">
              <p className="small">Choose the boards with your recipes (up to 20).</p>
              <ul className="board-picker__list">
                {boardPicker.boards.map((board) => (
                  <li key={board.id}>
                    <label className="board-picker__row">
                      <input type="checkbox" checked={boardPicker.chosen.has(board.id)} onChange={() => toggleBoard(board.id)} />
                      {board.imageUrl ? (
                        <img className="board-picker__cover" src={board.imageUrl} alt="" />
                      ) : (
                        <span className="board-picker__cover" aria-hidden="true" />
                      )}
                      <span className="board-picker__name">{board.name}</span>
                      {board.pinCount != null && <span className="muted small">{board.pinCount} pins</span>}
                    </label>
                  </li>
                ))}
              </ul>
              {boardPicker.boards.length === 0 && <p className="muted">No boards found on this Pinterest account.</p>}
              <div className="action-bar">
                <button
                  className="button button--primary"
                  onClick={() => handleSync([...boardPicker.chosen])}
                  disabled={busy || boardPicker.chosen.size === 0}
                >
                  {busy ? "Working…" : `Bring in ${boardPicker.chosen.size} board${boardPicker.chosen.size === 1 ? "" : "s"}`}
                </button>
                <button className="button" onClick={() => setBoardPicker(null)} disabled={busy}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="action-bar">
              {boardsChosen ? (
                <button className="button button--primary" onClick={() => handleSync()} disabled={busy}>
                  {busy ? "Working…" : "Sync my pins"}
                </button>
              ) : null}
              <button className={`button ${boardsChosen ? "" : "button--primary"}`} onClick={openBoardPicker} disabled={busy}>
                {boardsChosen ? "Change boards" : "Choose boards"}
              </button>
              <button className="button" onClick={handleDisconnect} disabled={busy}>
                Disconnect
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="muted">
            Bring your saved Pinterest recipes into the app. You'll sign in on Pinterest's own page; this app never sees
            your password.
          </p>
          <button className="button button--pinterest" onClick={() => run(startPinterestConnect)} disabled={busy}>
            {busy ? "Opening Pinterest…" : "Connect Pinterest"}
          </button>
        </>
      )}

      {message && <p className="success-text">{message}</p>}
      {error && <p className="error-text">{error}</p>}
    </section>
  );
}

/** Sample kitchen and "start over". */
function DataSection() {
  const { uid, rawCollections } = useData();
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const sampleCount = countSampleItems(rawCollections);
  const totalCount = Object.entries(rawCollections)
    .filter(([name]) => name !== "pinterestPins")
    .reduce((sum, [, items]) => sum + items.length, 0);

  async function run(task, doneMessage) {
    setBusy(true);
    try {
      await task();
      toast(doneMessage);
    } catch (error) {
      toast(error.message || "That didn't work. Please try again.", { error: true });
    } finally {
      setBusy(false);
    }
  }

  async function handleClearAll() {
    const ok = await confirm({
      title: "Delete everything?",
      message: `This permanently deletes all ${totalCount} items: your pantry, recipes, staples, shopping list and saved receipt fixes. This can't be undone.`,
      confirmLabel: "Delete everything",
      danger: true,
    });
    if (ok) run(() => clearAllData(uid, rawCollections), "Everything was deleted");
  }

  return (
    <section className="card">
      <h2>Your data</h2>
      <p className="muted">
        The sample kitchen adds example groceries, recipes and a shopping list so you can try every feature. Examples are
        labeled and can be removed without touching your own items.
      </p>
      <div className="action-bar">
        {sampleCount > 0 ? (
          <button className="button" disabled={busy} onClick={() => run(() => removeSampleData(uid, rawCollections), "Sample data removed")}>
            Remove sample data ({sampleCount})
          </button>
        ) : (
          <button className="button" disabled={busy} onClick={() => run(() => loadSampleKitchen(uid), "Sample kitchen added")}>
            Load sample kitchen
          </button>
        )}
        <button className="button button--danger-outline" disabled={busy || totalCount === 0} onClick={handleClearAll}>
          Delete everything
        </button>
      </div>
      {/* Full address so it also works from the claude.ai test copy. */}
      <p className="muted small">
        <a href="https://kitchen.kenndoesdev.com/privacy" target="_blank" rel="noreferrer">Privacy policy</a>
      </p>
    </section>
  );
}

/**
 * Owner only. Copies your receipt fixes in the format of the built-in
 * starter list (src/data/receiptStarterList.json), so they can be pasted
 * into the code and help everyone who uses the app.
 */
function StarterListSection() {
  const { receiptCorrections } = useData();
  const toast = useToast();
  const [copiedText, setCopiedText] = useState("");

  async function handleCopy() {
    const text = correctionsAsStarterItems(receiptCorrections);
    try {
      await navigator.clipboard.writeText(text); // must run right inside the click
      toast(`Copied ${receiptCorrections.length} fixes`);
      setCopiedText("");
    } catch {
      // Some browsers block copying; show the text so it can be selected by hand.
      setCopiedText(text);
    }
  }

  return (
    <section className="card">
      <h2>Receipt starter list</h2>
      <p className="muted">
        Only you see this. You've saved <strong>{receiptCorrections.length}</strong> receipt{" "}
        {receiptCorrections.length === 1 ? "fix" : "fixes"}. Scan old receipts and use <strong>Save fixes only</strong> to
        teach the app without adding food. Then copy them into the starter list so every user benefits (see
        docs/06-making-changes.md).
      </p>
      <button className="button" onClick={handleCopy} disabled={receiptCorrections.length === 0}>
        Copy for the starter list
      </button>
      {copiedText && (
        <textarea className="starter-copy" readOnly rows={8} value={copiedText} aria-label="Receipt fixes to copy" onFocus={(e) => e.target.select()} />
      )}
    </section>
  );
}

/**
 * Send feedback or a bug report. The server emails it to Daniel (through
 * Resend) with "[Kitchen]" in the subject. The email box starts with your
 * account email so Daniel can reply; clear it to stay anonymous.
 */
function FeedbackSection() {
  const { user } = useAuth();
  const showToast = useToast();
  const [kind, setKind] = useState("feedback");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState(user.email || "");
  const [website, setWebsite] = useState(""); // hidden spam trap
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSend(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await backend.callServer(
        "sendFeedback",
        { kind, message, email, website, page: "App: Settings", device: navigator.userAgent },
        { timeout: 20000, featureName: "Sending feedback" }
      );
      setMessage("");
      showToast("Thanks! Your message was sent.");
    } catch (sendError) {
      setError(sendError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Send feedback</h2>
      <p className="muted">Found a bug or have an idea? It goes straight to Daniel.</p>
      <form className="feedback-form" onSubmit={handleSend}>
        <label className="field">
          <span>Type</span>
          <select value={kind} onChange={(event) => setKind(event.target.value)}>
            <option value="feedback">Feedback or idea</option>
            <option value="bug">Bug report</option>
          </select>
        </label>
        <label className="field">
          <span>Message</span>
          <textarea
            rows={5}
            maxLength={4000}
            required
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={kind === "bug" ? "What happened, and what did you expect?" : "What's on your mind?"}
          />
        </label>
        <label className="field">
          <span>Your email (optional, for a reply)</span>
          <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {/* Spam trap: hidden from people, filled in by bots. */}
        <input className="visually-hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(event) => setWebsite(event.target.value)} />
        {error && <p className="error-text">{error}</p>}
        <div className="action-bar">
          <button className="button button--primary" disabled={busy || message.trim().length < 3}>
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
      </form>
    </section>
  );
}

/** Automatic / Light / Dark. Saved on this device only (lib/theme.js). */
function AppearanceSection() {
  const [choice, setChoice] = useState(getThemeChoice);

  function pick(next) {
    setChoice(next);
    setThemeChoice(next);
  }

  return (
    <section className="card">
      <h2>Appearance</h2>
      <div className="segmented segmented--roomy" role="group" aria-label="Appearance">
        {THEME_CHOICES.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={choice === value}
            className={choice === value ? "segmented__option--active" : ""}
            onClick={() => pick(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="muted small">Automatic follows your phone's light or dark setting. Saved on this device.</p>
    </section>
  );
}
