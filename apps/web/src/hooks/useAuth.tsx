import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getRedirectResult,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from "firebase/auth";
import { auth } from "../firebase/client";
import { firebaseConfigured } from "../config";
import { api } from "../services/api";

interface AuthState {
  user: User | null;
  loading: boolean;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseConfigured) {
      setLoading(false);
      return;
    }
    void getRedirectResult(auth).catch(() =>
      setError("ההתחברות לא הושלמה. נסו שוב."),
    );
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      setLoading(false);
      if (next) void api.me(next).catch(() => undefined);
    });
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      error,
      login: async () => {
        if (!firebaseConfigured) {
          setError("יש להשלים תחילה את הגדרות Firebase בקובץ הסביבה.");
          return;
        }
        setError(null);
        await setPersistence(auth, browserLocalPersistence);
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        try {
          await signInWithPopup(auth, provider);
        } catch (reason) {
          const code = (reason as { code?: string }).code;
          if (
            code === "auth/popup-blocked" ||
            code === "auth/cancelled-popup-request" ||
            code === "auth/operation-not-supported-in-this-environment"
          ) {
            await signInWithRedirect(auth, provider);
            return;
          }
          setError("לא הצלחנו להתחבר עם Google. נסו שוב.");
        }
      },
      logout: () => signOut(auth),
    }),
    [error, loading, user],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
