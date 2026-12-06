"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { isAppRoutePath } from "@/components/daily-goal/goal-progress-provider";
import { useStreak, type StreakValue } from "@/lib/hooks/use-streak";
import { STREAK_DEFAULTS } from "@/lib/streak-utils";

const StreakContext = createContext<StreakValue | null>(null);

const EMPTY_STREAK: StreakValue = {
  status: "loading",
  settings: STREAK_DEFAULTS,
  streak: 0,
  capped: false,
  todayMet: false,
  todaySec: 0,
  best: STREAK_DEFAULTS.best,
  endedOn: null,
  bestEndedOn: null,
  weekStart: "mon",
  todayKey: null,
  error: null,
  retry: () => {},
  updateSettings: async () => STREAK_DEFAULTS,
  resetBest: async () => {},
  rebuildDays: async () => ({ checked: 0, fixed: 0 }),
  days: new Map(),
  profileLoading: false,
};

function LiveStreakProvider({ children }: { children: ReactNode }) {
  const value = useStreak();

  return (
    <StreakContext.Provider value={value}>{children}</StreakContext.Provider>
  );
}

/**
 * Shares one streak subscription for the whole app. Like the goal provider it
 * skips the auth and register routes, so nothing subscribes before login.
 */
export function StreakProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (!isAppRoutePath(pathname)) {
    return (
      <StreakContext.Provider value={EMPTY_STREAK}>
        {children}
      </StreakContext.Provider>
    );
  }

  return <LiveStreakProvider>{children}</LiveStreakProvider>;
}

export function useStreakContext(): StreakValue {
  const context = useContext(StreakContext);

  if (!context) {
    throw new Error("useStreakContext must be used within a StreakProvider");
  }

  return context;
}
