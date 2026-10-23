"use client";

import { ErrorBanner, LoadingText } from "@/app/tags/_components/ui";
import { useAuth } from "@/components/auth-provider";
import { useProfileTimezone } from "@/components/panel-data";
import { StatsDashboard } from "./_components/stats-dashboard";

const pageClassName =
  "mx-auto flex w-full max-w-6xl flex-1 flex-col px-3 pt-16 pb-24 md:px-6";

export default function Stats() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { timezone, loading, error, reload } = useProfileTimezone(uid, true);

  if (!uid || loading) {
    return (
      <main className={pageClassName}>
        <LoadingText />
      </main>
    );
  }

  if (error || !timezone) {
    return (
      <main className={pageClassName}>
        <ErrorBanner
          message={error ?? "Could not load your timezone."}
          onRetry={reload}
        />
      </main>
    );
  }

  return (
    <main className={pageClassName}>
      <StatsDashboard uid={uid} timezone={timezone} />
    </main>
  );
}
