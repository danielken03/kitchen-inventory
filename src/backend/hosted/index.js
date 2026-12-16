// ------------------------------------------------------------------
// HOSTED BACKEND (the test copy that runs inside Claude)
//
// Implements the same backend functions as the Firebase backend
// (see src/backend/README.md), but using the tools a page published
// on claude.ai can use instead of Firebase:
//
//   claude.use("user")    -> who is viewing (replaces Google sign-in)
//   claude.use("db")      -> a small database kept with the page
//   claude.use("sample")  -> asks Claude to read receipts, labels and recipes
//
// Data layout in the page's database:
//   data/users/{uid}/profile                  -> the user's profile
//   data/users/{uid}/kitchen/{collection}/{id} -> pantry, recipes, ...
// Everything under data/users/{uid} is private to that person.
//
// What the hosted copy can't do: Pinterest, barcode lookup and recipe
// import from a link all need to reach other websites, and a hosted page
// isn't allowed to. Those features are switched off below.
// ------------------------------------------------------------------
import prompts from "../../../functions/aiPrompts.json";
import { newId } from "../../lib/ids.js";

// window.claude only exists when the page runs inside Claude.
const claude = typeof window !== "undefined" ? window.claude : undefined;

// claude.use() gives each tool once; we keep the answers (promises).
const tools = {};
function useTool(name) {
  if (!claude?.use) return Promise.resolve(null);
  tools[name] ??= claude.use(name).catch(() => null);
  return tools[name];
}

// ---- Database addresses ---------------------------------------------
async function database() {
  const db = await useTool("db");
  if (!db) throw new Error("The hosted copy can't reach its saved data right now. Reopen the page and try again.");
  return db;
}
function kitchenCollection(db, uid, name) {
  return db.doc(`data/users/${uid}/kitchen`).collection(name);
}
function profileDoc(db, uid) {
  return db.doc(`data/users/${uid}/profile`);
}

/** Database errors arrive as {code, message}; this turns them into normal Errors. */
function asError(error) {
  if (error instanceof Error) return error;
  if (error?.code === "quota_exceeded") return new Error("The hosted copy's storage is full. Remove some items and try again.");
  return new Error(error?.message || "Saving didn't work. Please try again.");
}

/** Builds the full instructions for the AI from the shared prompt file. */
function buildPrompt(kind, input) {
  const lines = [...prompts[kind]];
  if (input.knownNames?.length) {
    lines.push("", `The user's known pantry names: ${input.knownNames.slice(0, 200).join(", ")}`);
  }
  if (input.knownCodes?.length) {
    lines.push("", "Known receipt codes:", ...input.knownCodes.slice(0, 300));
  }
  if (input.text) {
    lines.push("", "Here is the text:", "<<<", input.text.slice(0, 20000), ">>>");
  } else if (input.images?.length > 1) {
    lines.push(
      "",
      `${input.images.length} photos are attached. They are sections of ONE receipt, in order from top to bottom.`,
      "Neighboring photos may overlap: list each item only once, even if it appears in two photos."
    );
  } else {
    lines.push("", "The photo is attached.");
  }
  return lines.join("\n");
}

/** Friendly messages for AI errors (codes come from the sample tool). */
function aiErrorMessage(error) {
  switch (error?.code) {
    case "not_granted":
      return "Claude wasn't given permission to read photos on this page. You can allow it from the page's Permissions menu.";
    case "rate_limited":
      return "Claude is busy. Wait a minute and try again.";
    case "image_rejected":
      return "That photo couldn't be read. Try a clearer JPEG or PNG photo.";
    case "images_unavailable":
      return "Photo reading isn't available in this view. Try opening the page in the Claude app or claude.ai.";
    case "invalid_json":
      return "Claude's answer came back garbled. Please try again.";
    default:
      return error?.message || "Claude couldn't read that. Please try again.";
  }
}

const hostedBackend = {
  name: "hosted",
  isConfigured: true,
  routerType: "memory", // hosted pages can't change their URL, so pages switch in memory
  features: {
    googleSignIn: false,
    pinterest: false,
    barcodeLookup: false,
    recipeUrlImport: false,
    aiScan: true,
    feedback: false, // Settings → Send feedback (emails Daniel through Resend)
    camera: false, // claude.ai pages can't open the camera: photos come from the camera roll
  },

  // ----- Who is viewing -----
  watchUser(callback) {
    let cancelled = false;
    (async () => {
      const [userTool, db] = await Promise.all([useTool("user"), useTool("db")]);
      const uid = userTool ? await userTool.id() : null;
      if (cancelled) return;
      if (!uid || !db) {
        callback(null); // not signed in to claude.ai, or no database here
        return;
      }
      const me = await userTool.me().catch(() => null);
      // The page's owner on claude.ai gets the owner-only starter-list tools.
      const isOwner = await Promise.resolve(userTool.isOwner?.()).catch(() => false);
      if (cancelled) return;
      callback({
        uid,
        displayName: me?.name || "You",
        email: me?.email || "",
        photoURL: me?.avatarUrl || "",
        isOwner: isOwner === true,
      });
    })().catch(() => !cancelled && callback(null));
    return () => {
      cancelled = true;
    };
  },

  async signIn() {
    // Nothing to do: the viewer is already signed in to claude.ai.
  },
  async signOut() {
    // Not available in the hosted copy.
  },

  // ----- Reading (live) -----
  watchCollection(uid, name, onItems, onError) {
    let unsubscribe = () => {};
    let stopped = false;
    database()
      .then((db) => {
        if (stopped) return;
        unsubscribe = kitchenCollection(db, uid, name).onSnapshot(
          (snapshot) => onItems(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
          (error) => onError?.(asError(error))
        );
      })
      .catch((error) => onError?.(asError(error)));
    return () => {
      stopped = true;
      unsubscribe();
    };
  },

  watchProfile(uid, onProfile) {
    let unsubscribe = () => {};
    let stopped = false;
    database()
      .then((db) => {
        if (stopped) return;
        unsubscribe = profileDoc(db, uid).onSnapshot(
          (snapshot) => onProfile(snapshot.exists ? { ...snapshot.data() } : {}),
          () => onProfile({})
        );
      })
      .catch(() => onProfile({}));
    return () => {
      stopped = true;
      unsubscribe();
    };
  },

  async saveProfile(uid, fields) {
    const ref = profileDoc(await database(), uid);
    const current = await ref.get();
    await ref.set({ ...(current.exists ? current.data() : {}), ...fields }).catch((e) => {
      throw asError(e);
    });
  },

  // ----- Writing -----
  async add(uid, name, data) {
    const id = newId();
    await this.set(uid, name, id, data);
    return id;
  },

  async set(uid, name, id, data) {
    const db = await database();
    await kitchenCollection(db, uid, name).doc(id).set(data).catch((e) => {
      throw asError(e);
    });
  },

  async update(uid, name, id, fields) {
    const db = await database();
    await kitchenCollection(db, uid, name).doc(id).update(fields).catch((e) => {
      throw asError(e);
    });
  },

  async remove(uid, name, id) {
    const db = await database();
    await kitchenCollection(db, uid, name).doc(id).delete().catch((e) => {
      throw asError(e);
    });
  },

  /**
   * This database has no all-or-nothing batches, so changes are saved
   * one small group at a time (4 at once keeps it fast without
   * overloading it).
   */
  async writeMany(uid, operations) {
    for (let start = 0; start < operations.length; start += 4) {
      await Promise.all(
        operations.slice(start, start + 4).map((operation) => {
          const id = operation.id || newId();
          if (operation.op === "set") return this.set(uid, operation.collection, id, operation.data);
          if (operation.op === "update") return this.update(uid, operation.collection, id, operation.data);
          if (operation.op === "delete") return this.remove(uid, operation.collection, id);
          return null;
        })
      );
    }
  },

  // ----- AI -----
  async aiExtract(kind, input) {
    const sample = await useTool("sample");
    if (!sample) throw new Error("Asking Claude isn't available in this view.");

    const options = { modelTier: "default" };
    if (input.images?.length) options.images = input.images;

    try {
      return await sample.json(buildPrompt(kind, input), options);
    } catch (error) {
      throw new Error(aiErrorMessage(error));
    }
  },

  async callServer() {
    throw new Error("This feature needs the full Firebase version of the app.");
  },
};

export default hostedBackend;
