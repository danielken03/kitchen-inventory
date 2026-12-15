// ------------------------------------------------------------------
// Keeps track of who is signed in, and shares that with every page.
//
// Any component can call useAuth() to get:
//   user        -> { uid, displayName, email, photoURL } or null
//   loading     -> true until we know whether someone is signed in
//   signIn()    -> opens Google sign-in (Firebase version)
//   signOut()   -> signs out
//
// The actual signing in is done by the backend (src/backend/...).
// ------------------------------------------------------------------
import { createContext, useContext, useEffect, useState } from "react";
import backend from "@backend";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // The backend calls this now, and again whenever someone signs in or out.
    const unsubscribe = backend.watchUser((newUser) => {
      setUser(newUser);
      setLoading(false);
    });
    return unsubscribe; // stop listening if this component goes away
  }, []);

  const value = {
    user,
    loading,
    signIn: () => backend.signIn(),
    signOut: () => backend.signOut(),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
