"use client";

import type { User } from "firebase/auth";
import { doc, getDoc, Timestamp } from "firebase/firestore";
import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { db } from "@/lib/firebase";

type ProfileData = {
  name: string;
  timezone: string;
  weekStart: string;
  createdAt: Timestamp | null;
};

const formatDate = (timestamp: Timestamp | null) =>
  timestamp
    ? timestamp.toDate().toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—";

const ProfileDetails = ({ user }: { user: User }) => {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        const snapshot = await getDoc(doc(db, "users", user.uid));

        if (!active) return;

        if (!snapshot.exists()) {
          setError("Profile not found.");
          return;
        }

        const data = snapshot.data();
        setProfile({
          name:
            typeof data.name === "string"
              ? data.name
              : (user.displayName ?? ""),
          timezone: typeof data.timezone === "string" ? data.timezone : "",
          weekStart: typeof data.weekStart === "string" ? data.weekStart : "",
          createdAt:
            data.createdAt instanceof Timestamp ? data.createdAt : null,
        });
      } catch {
        if (active) setError("Could not load your profile.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProfile();

    return () => {
      active = false;
    };
  }, [user]);

  if (loading) {
    return (
      <p className="text-sm text-zinc-500 uppercase">loading profile...</p>
    );
  }

  if (error) {
    return (
      <p role="alert" className="text-sm text-red-500">
        {error}
      </p>
    );
  }

  const rows = [
    { label: "name", value: profile?.name || user.displayName || "—" },
    { label: "email", value: user.email ?? "—" },
    { label: "timezone", value: profile?.timezone || "—" },
    { label: "week starts", value: profile?.weekStart || "—" },
    { label: "member since", value: formatDate(profile?.createdAt ?? null) },
    { label: "email verified", value: user.emailVerified ? "yes" : "no" },
  ];

  return (
    <section className="w-full max-w-md">
      <h1 className="mb-6 text-lg uppercase">profile</h1>
      <dl className="divide-y divide-foreground/20 border-y border-foreground/20">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 py-2">
            <dt className="text-xs tracking-wide text-zinc-500 uppercase">
              {row.label}
            </dt>
            <dd className="truncate text-sm">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export default function Profile() {
  return (
    <main className="flex flex-1 items-center justify-center p-4 pt-16 pb-24">
      <AuthGuard>{(user) => <ProfileDetails user={user} />}</AuthGuard>
    </main>
  );
}
