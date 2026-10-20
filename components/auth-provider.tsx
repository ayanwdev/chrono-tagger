"use client";

import { usePathname, useRouter } from "next/navigation";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import AuthChecking from "./auth-checking";
import { getFirebaseAuth } from "@/lib/firebase";

const publicRoutes = ["/auth", "/forgot", "/terms"];

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  authBusy: boolean;
  setAuthBusy: (busy: boolean) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (user) => {
      setUser(user);
      setLoading(false);
    });
  }, []);

  const isPublic = publicRoutes.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`),
  );
  const redirecting = !loading && !user && !isPublic;
  const redirectingFromAuth =
    !loading && !!user && pathname === "/auth" && !authBusy;

  useEffect(() => {
    if (redirecting) {
      router.replace("/auth");
    } else if (redirectingFromAuth) {
      router.replace("/");
    }
  }, [redirecting, redirectingFromAuth, router]);

  const checking = loading || redirecting || redirectingFromAuth;

  return (
    <AuthContext.Provider value={{ user, loading, authBusy, setAuthBusy }}>
      <div className={checking ? "invisible contents" : "contents"}>
        {children}
      </div>
      {checking ? <AuthChecking /> : null}
    </AuthContext.Provider>
  );
}

function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }

  return context;
}

export { AuthProvider, useAuth };
