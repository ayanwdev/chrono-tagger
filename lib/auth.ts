// lib/auth.ts
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  deleteUser,
  type User,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { FirebaseError } from "firebase/app";
import { db, getFirebaseAuth } from "@/lib/firebase";

export type WeekStart = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type RegisterData = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  timezone: string;
  weekStart: WeekStart;
  acceptedTerms: boolean;
};

export type LoginData = {
  email: string;
  password: string;
};

export type AuthErrorCode =
  | "validation"
  | "email-in-use"
  | "invalid-email"
  | "weak-password"
  | "invalid-credentials"
  | "user-disabled"
  | "too-many-requests"
  | "network"
  | "profile-creation-failed"
  | "unknown";

export class AuthError extends Error {
  constructor(
    public code: AuthErrorCode,
    message: string,
    public field?: keyof RegisterData | keyof LoginData,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

const WEEK_STARTS: WeekStart[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function fail(message: string, field: AuthError["field"]): never {
  throw new AuthError("validation", message, field);
}

function validateRegister(data: RegisterData): void {
  const name = data.name?.trim() ?? "";
  if (name.length < 1 || name.length > 32)
    fail("Name must be 1-32 characters.", "name");
  if (!EMAIL_RE.test(data.email?.trim() ?? ""))
    fail("Enter a valid email address.", "email");
  if (!data.password || data.password.length < 8)
    fail("Password must be at least 8 characters.", "password");
  if (data.password.length > 128) fail("Password is too long.", "password");
  if (data.password !== data.confirmPassword)
    fail("Passwords do not match.", "confirmPassword");
  if (!data.timezone || !isValidTimezone(data.timezone))
    fail("Select a valid timezone.", "timezone");
  if (!WEEK_STARTS.includes(data.weekStart))
    fail("Select a valid week start.", "weekStart");
  if (data.acceptedTerms !== true)
    fail("You must accept the terms to continue.", "acceptedTerms");
}

function validateLogin(data: LoginData): void {
  if (!EMAIL_RE.test(data.email?.trim() ?? ""))
    fail("Enter a valid email address.", "email");
  if (!data.password) fail("Enter your password.", "password");
}

function mapFirebaseError(err: unknown): AuthError {
  if (err instanceof AuthError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "auth/email-already-in-use":
        return new AuthError(
          "email-in-use",
          "An account with this email already exists.",
          "email",
        );
      case "auth/invalid-email":
        return new AuthError(
          "invalid-email",
          "Enter a valid email address.",
          "email",
        );
      case "auth/weak-password":
        return new AuthError(
          "weak-password",
          "Password is too weak.",
          "password",
        );
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        // Same message for all three: don't reveal which emails exist
        return new AuthError(
          "invalid-credentials",
          "Incorrect email or password.",
        );
      case "auth/user-disabled":
        return new AuthError(
          "user-disabled",
          "This account has been disabled.",
        );
      case "auth/too-many-requests":
        return new AuthError(
          "too-many-requests",
          "Too many attempts. Try again later.",
        );
      case "auth/network-request-failed":
        return new AuthError(
          "network",
          "Network error. Check your connection and try again.",
        );
    }
  }
  return new AuthError("unknown", "Something went wrong. Please try again.");
}

export async function register(data: RegisterData): Promise<User> {
  validateRegister(data);

  const name = data.name.trim();
  const email = data.email.trim().toLowerCase();
  const auth = getFirebaseAuth();

  let user: User;
  try {
    const cred = await createUserWithEmailAndPassword(
      auth,
      email,
      data.password,
    );
    user = cred.user;
  } catch (err) {
    throw mapFirebaseError(err);
  }

  try {
    await Promise.all([
      updateProfile(user, { displayName: name }),
      setDoc(doc(db, "users", user.uid), {
        name,
        timezone: data.timezone,
        weekStart: data.weekStart,
        createdAt: serverTimestamp(),
      }),
    ]);
    return user;
  } catch (err) {
    // Roll back so we don't leave an auth user with no profile doc
    try {
      await deleteUser(user);
    } catch {
      await signOut(auth).catch(() => {});
    }
    const mapped = mapFirebaseError(err);
    throw mapped.code === "network"
      ? mapped
      : new AuthError(
          "profile-creation-failed",
          "Could not finish creating your account. Please try again.",
        );
  }
}

export async function login(data: LoginData): Promise<User> {
  validateLogin(data);
  try {
    const cred = await signInWithEmailAndPassword(
      getFirebaseAuth(),
      data.email.trim().toLowerCase(),
      data.password,
    );
    return cred.user;
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function logout(): Promise<void> {
  try {
    await signOut(getFirebaseAuth());
  } catch (err) {
    throw mapFirebaseError(err);
  }
}
