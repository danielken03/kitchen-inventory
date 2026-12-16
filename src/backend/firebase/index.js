// ------------------------------------------------------------------
// FIREBASE BACKEND (the real app)
//
// Implements the backend functions described in src/backend/README.md
// using Firebase:
//   - Firebase Authentication  -> Google sign-in
//   - Cloud Firestore          -> the database
//   - Cloud Functions          -> server code (Pinterest, AI scanning,
//                                 recipe import from a link)
//
// Data layout in Firestore:  users/{uid}/{collection}/{itemId}
// The profile lives in the user document itself: users/{uid}
// ------------------------------------------------------------------
import { initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { newId } from "../../lib/ids.js";
import { blobToBase64 } from "../../lib/images.js";
import { OWNER_EMAILS } from "../../appConfig.js";

// ---- 1. Connect to your Firebase project ---------------------------
// The values come from the .env.local file (copy .env.example to start).
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

// Only start Firebase if the settings are filled in. Otherwise the app
// shows a "finish setup" screen instead of crashing.
const app = isConfigured ? initializeApp(firebaseConfig) : null;
const auth = app ? getAuth(app) : null;
const db = app ? getFirestore(app) : null;
const functions = app ? getFunctions(app, "us-central1") : null;
const googleProvider = new GoogleAuthProvider();

// ---- 2. Small helpers that build database addresses ----------------
function userDoc(uid) {
  return doc(db, "users", uid);
}
function itemCollection(uid, name) {
  return collection(db, "users", uid, name);
}
function itemDoc(uid, name, id) {
  return doc(db, "users", uid, name, id);
}

/** Turns a Cloud Function error into a sentence a person can act on. */
function friendlyServerError(error, featureName) {
  const notDeployed =
    error?.code === "functions/not-found" ||
    (error?.code === "functions/internal" && error?.message === "internal");
  if (notDeployed) {
    return new Error(`${featureName} isn't set up on the server yet. See docs/04-server-setup.md.`);
  }
  return new Error(error?.message || `${featureName} didn't work. Please try again.`);
}

// ---- 3. The backend object ------------------------------------------
const firebaseBackend = {
  name: "firebase",
  isConfigured,
  routerType: "browser",
  features: {
    googleSignIn: true,
    // Turned on by VITE_PINTEREST_ENABLED=true in .env.production once the Pinterest app is set up.
    pinterest: import.meta.env.VITE_PINTEREST_ENABLED === "true",
    barcodeLookup: true,
    recipeUrlImport: true,
    aiScan: true,
    feedback: true, // Settings → Send feedback (emails Daniel through Resend)
    camera: true, // phones offer "Take Photo" on photo buttons
  },

  // ----- Sign-in -----
  watchUser(callback) {
    return onAuthStateChanged(auth, (firebaseUser) => {
      if (!firebaseUser) {
        callback(null);
        return;
      }
      const user = {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName || "",
        email: firebaseUser.email || "",
        photoURL: firebaseUser.photoURL || "",
        isOwner: OWNER_EMAILS.map((e) => e.toLowerCase()).includes((firebaseUser.email || "").toLowerCase()),
      };
      callback(user);

      // Keep basic profile info in the database (merge = keep other fields).
      setDoc(
        userDoc(user.uid),
        { displayName: user.displayName, email: user.email, lastSignInAt: Date.now() },
        { merge: true }
      ).catch((error) => console.error("Couldn't save profile:", error));
    });
  },

  async signIn() {
    await signInWithPopup(auth, googleProvider);
  },

  async signOut() {
    await firebaseSignOut(auth);
  },

  // ----- Reading (live) -----
  watchCollection(uid, name, onItems, onError) {
    return onSnapshot(
      itemCollection(uid, name),
      (snapshot) => onItems(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (error) => onError?.(error)
    );
  },

  watchProfile(uid, onProfile) {
    return onSnapshot(userDoc(uid), (snapshot) => onProfile(snapshot.exists() ? snapshot.data() : {}));
  },

  async saveProfile(uid, fields) {
    await setDoc(userDoc(uid), fields, { merge: true });
  },

  // ----- Writing -----
  async add(uid, name, data) {
    const id = newId();
    await setDoc(itemDoc(uid, name, id), data);
    return id;
  },

  async set(uid, name, id, data) {
    await setDoc(itemDoc(uid, name, id), data);
  },

  async update(uid, name, id, fields) {
    await updateDoc(itemDoc(uid, name, id), fields);
  },

  async remove(uid, name, id) {
    await deleteDoc(itemDoc(uid, name, id));
  },

  /**
   * Several changes saved together. Firestore "batches" are all-or-nothing:
   * either every change is saved or none are. A batch holds up to 500
   * changes, so bigger lists are split into chunks.
   */
  async writeMany(uid, operations) {
    for (let start = 0; start < operations.length; start += 450) {
      const batch = writeBatch(db);
      for (const operation of operations.slice(start, start + 450)) {
        const ref = itemDoc(uid, operation.collection, operation.id || newId());
        if (operation.op === "set") batch.set(ref, operation.data);
        if (operation.op === "update") batch.update(ref, operation.data);
        if (operation.op === "delete") batch.delete(ref);
      }
      await batch.commit();
    }
  },

  // ----- AI and server features -----
  async aiExtract(kind, input) {
    const request = { kind, knownNames: input.knownNames || [], knownCodes: input.knownCodes || [] };
    if (input.images?.length) {
      request.images = await Promise.all(
        input.images.map(async (image) => ({ data: await blobToBase64(image), mediaType: image.type || "image/jpeg" }))
      );
    }
    if (input.text) request.text = input.text;

    try {
      const callable = httpsCallable(functions, "aiExtract", { timeout: 120000 });
      const result = await callable(request);
      return result.data;
    } catch (error) {
      throw friendlyServerError(error, "AI scanning");
    }
  },

  async callServer(name, data, { timeout = 60000, featureName = "That feature" } = {}) {
    try {
      const callable = httpsCallable(functions, name, { timeout });
      const result = await callable(data);
      return result.data;
    } catch (error) {
      throw friendlyServerError(error, featureName);
    }
  },
};

export default firebaseBackend;
