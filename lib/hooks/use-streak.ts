"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useProfileTimezone } from "@/components/panel-data";
import { addDaysToKey, zonedDayKey } from "@/lib/goal-utils";
import { useNow } from "@/lib/hooks/use-now";
import {
  createStreakManager,
  StreakError,
  type DayTotals,
  type StreakSettings,
  type StreakSettingsPatch,
} from "@/lib/managers/streak";
import {
  STREAK_DEFAULTS,
  STREAK_LIMITS,
  computeStreak,
} from "@/lib/streak-utils";

export type StreakStatus = "loading" | "ready" | "error";

type SettingsState = {
  key: string;
  settings: StreakSettings;
};

type DaysState = {
  key: string;
  days: DayTotals;
};

const EMPTY_TOTALS: DayTotals = new Map();

// `days` is one small doc per local day. Firestore reads are cheapest with
// offline persistence enabled: up to 400 docs load once from the server and
// later snapshots only bill the changed documents. Persistence is not enabled
// in `lib/firebase.ts` today, so every cold start re-reads the window.
export function useStreak() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const {
    timezone,
    weekStart,
    loading: profileLoading,
    error: profileError,
  } = useProfileTimezone(uid, true);

  const manager = useMemo(
    () => (uid && timezone ? createStreakManager(uid, timezone) : null),
    [uid, timezone],
  );

  const now = useNow(timezone);
  const todayKey = timezone === null ? null : zonedDayKey(now, timezone);

  const managerKey = manager && todayKey ? `${uid}:${timezone}` : null;

  const [settingsState, setSettingsState] = useState<SettingsState | null>(
    null,
  );
  const [daysState, setDaysState] = useState<DaysState | null>(null);
  const [listenerError, setListenerError] = useState<StreakError | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!manager || !managerKey) {
      return;
    }

    let active = true;

    const unsubscribe = manager.subscribeSettings(
      (next) => {
        if (!active) return;
        setSettingsState({ key: managerKey, settings: next });
        setListenerError(null);
      },
      (error) => {
        if (!active) return;
        setListenerError(error);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [manager, managerKey, version]);

  const windowKey =
    todayKey === null
      ? null
      : `${addDaysToKey(todayKey, -STREAK_LIMITS.lookbackDays)}:${todayKey}`;

  useEffect(() => {
    if (!manager || windowKey === null || todayKey === null) {
      return;
    }

    let active = true;
    const fromKey = addDaysToKey(todayKey, -STREAK_LIMITS.lookbackDays);
    const key = windowKey;

    const unsubscribe = manager.subscribeDays(
      fromKey,
      todayKey,
      (next) => {
        if (!active) return;
        setDaysState({ key, days: next });
        setListenerError(null);
      },
      (error) => {
        if (!active) return;
        setListenerError(error);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [manager, windowKey, todayKey, version]);

  const settings =
    settingsState?.key === managerKey ? settingsState.settings : null;
  const days = daysState?.key === windowKey ? daysState.days : null;

  const derived = useMemo(() => {
    if (!settings || !days || todayKey === null) {
      return null;
    }

    return computeStreak({
      days,
      settings: {
        minSec: settings.minSec,
        restWeekdays: settings.restWeekdays,
      },
      todayKey,
    });
  }, [settings, days, todayKey]);

  // Record a new best once per value. Failures are swallowed: the next change
  // (a new session or the next day) retries.
  const recordedRef = useRef(0);

  useEffect(() => {
    if (!manager || !settings || !derived) {
      return;
    }

    if (derived.streak <= settings.best) {
      // Nothing pending. Re-arm so a later `RESET RECORD` can record the same
      // streak again instead of waiting for it to grow.
      recordedRef.current = 0;
      return;
    }

    if (recordedRef.current >= derived.streak) {
      return;
    }

    recordedRef.current = derived.streak;
    void manager.recordBest(derived.streak, derived.endedOn).catch(() => {
      // Allow a later render to retry the same value.
      if (recordedRef.current === derived.streak) {
        recordedRef.current = 0;
      }
    });
  }, [manager, settings, derived]);

  const unavailable = useCallback(() => {
    throw new StreakError("unknown", "Could not load your streak.");
  }, []);

  const updateSettings = useCallback(
    (patch: StreakSettingsPatch) =>
      manager ? manager.updateSettings(patch) : unavailable(),
    [manager, unavailable],
  );

  const resetBest = useCallback(
    () => (manager ? manager.resetBest() : unavailable()),
    [manager, unavailable],
  );

  const rebuildDays = useCallback(
    (opts?: { fromKey?: string; toKey?: string; fillMissingDay?: boolean }) =>
      manager ? manager.rebuildDays(opts) : unavailable(),
    [manager, unavailable],
  );

  // The provider value is rebuilt every render, so this needs no memo.
  const retry = () => {
    setSettingsState(null);
    setDaysState(null);
    setListenerError(null);
    setVersion((current) => current + 1);
  };

  const profileFailure =
    profileError !== null
      ? new StreakError("unknown", "Could not load your streak.")
      : null;
  const error = listenerError ?? profileFailure;
  const loaded = settings !== null && days !== null && derived !== null;
  const status: StreakStatus =
    error !== null ? "error" : loaded ? "ready" : "loading";

  return {
    status,
    settings: settings ?? STREAK_DEFAULTS,
    streak: derived?.streak ?? 0,
    capped: derived?.capped ?? false,
    todayMet: derived?.todayMet ?? false,
    todaySec: derived?.todaySec ?? 0,
    best: settings?.best ?? STREAK_DEFAULTS.best,
    endedOn: derived?.endedOn ?? null,
    bestEndedOn: settings?.bestEndedOn ?? null,
    weekStart,
    // The heatmap needs the same local "today" the streak math uses and cannot
    // derive it without the profile timezone, so expose the computed key.
    todayKey,
    error,
    retry,
    updateSettings,
    resetBest,
    rebuildDays,
    days: days ?? EMPTY_TOTALS,
    profileLoading,
  };
}

export type StreakValue = ReturnType<typeof useStreak>;
