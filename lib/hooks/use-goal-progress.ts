"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { db } from "@/lib/firebase";
import {
  goalProgress,
  periodRange,
  type GoalProgress,
  type WeekStart,
} from "@/lib/goal-utils";
import { useNow } from "@/lib/hooks/use-now";
import { createGoalManager, GoalError, type Goal } from "@/lib/managers/goal";
import {
  createSessionManager,
  type Session,
  type SessionError,
} from "@/lib/managers/session";

export type GoalWithProgress = {
  goal: Goal;
  progress: GoalProgress;
};

export type PrimaryProgress = GoalWithProgress;

export type GoalProgressStatus = "loading" | "ready" | "error";

export type GoalProgressError = GoalError | SessionError;

type Profile = {
  timezone: string;
  weekStart: WeekStart;
};

type ProfileState = {
  uid: string;
  profile: Profile | null;
  error: GoalError | null;
};

type GoalsState = {
  uid: string;
  goals: Goal[];
};

type SessionState = {
  fromMs: number;
  sessions: Session[];
};

const WEEK_STARTS: WeekStart[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

const EMPTY_SESSIONS: Session[] = [];

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function isWeekStart(value: unknown): value is WeekStart {
  return typeof value === "string" && WEEK_STARTS.includes(value as WeekStart);
}

// The GoalProgressProvider owns the single instance of this hook; do not call
// it once per page.
export function useGoalProgress() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const goalManager = useMemo(
    () => (uid ? createGoalManager(uid) : null),
    [uid],
  );

  const [profileState, setProfileState] = useState<ProfileState | null>(null);
  const [goalsState, setGoalsState] = useState<GoalsState | null>(null);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [listenerError, setListenerError] = useState<GoalProgressError | null>(
    null,
  );
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!uid) {
      return;
    }

    return onSnapshot(
      doc(db, "users", uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setProfileState({
            uid,
            profile: null,
            error: new GoalError("not-found", "Profile not found."),
          });
          return;
        }

        const data = snapshot.data();
        const timezone = data.timezone;
        const weekStart = data.weekStart;

        if (
          typeof timezone !== "string" ||
          !isValidTimezone(timezone) ||
          !isWeekStart(weekStart)
        ) {
          setProfileState({
            uid,
            profile: null,
            error: new GoalError("validation", "Could not load your profile."),
          });
          return;
        }

        setProfileState({
          uid,
          profile: { timezone, weekStart },
          error: null,
        });
      },
      () => {
        setProfileState({
          uid,
          profile: null,
          error: new GoalError("network", "Could not load your profile."),
        });
      },
    );
  }, [uid, version]);

  useEffect(() => {
    if (!goalManager || !uid) {
      return;
    }

    let active = true;

    const unsubscribe = goalManager.subscribeGoals(
      (next) => {
        if (!active) return;
        setGoalsState({ uid, goals: next });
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
  }, [goalManager, uid, version]);

  const profile = profileState?.uid === uid ? profileState.profile : null;
  const profileError = profileState?.uid === uid ? profileState.error : null;
  const goals = goalsState?.uid === uid ? goalsState.goals : null;
  const timezone = profile?.timezone ?? null;
  const weekStart = profile?.weekStart ?? null;

  const sessionManager = useMemo(
    () => (uid && timezone ? createSessionManager(uid, timezone) : null),
    [uid, timezone],
  );

  const now = useNow(timezone);

  const goalsKey = useMemo(
    () => (goals ?? []).map((goal) => `${goal.id}:${goal.period}`).join("|"),
    [goals],
  );

  const liveFromMs = useMemo(() => {
    if (
      now.getTime() === 0 ||
      timezone === null ||
      weekStart === null ||
      goalsKey.length === 0
    ) {
      return null;
    }

    let earliest: number | null = null;

    for (const goal of goals ?? []) {
      const { start } = periodRange(goal.period, now, timezone, weekStart);
      const startMs = start.getTime();

      if (earliest === null || startMs < earliest) {
        earliest = startMs;
      }
    }

    return earliest;
  }, [timezone, weekStart, goalsKey, goals, now]);

  useEffect(() => {
    if (!sessionManager || liveFromMs === null) {
      return;
    }

    let active = true;

    const unsubscribe = sessionManager.subscribeSessions(
      { from: new Date(liveFromMs), countedOnly: true },
      (next) => {
        if (!active) return;
        setSessionState({ fromMs: liveFromMs, sessions: next });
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
  }, [sessionManager, liveFromMs, version]);

  const liveSessions =
    liveFromMs !== null && sessionState?.fromMs === liveFromMs
      ? sessionState.sessions
      : null;
  const sessions = liveSessions ?? EMPTY_SESSIONS;
  const sessionsLoaded =
    liveFromMs === null
      ? goals !== null && goals.length === 0
      : liveSessions !== null;

  const retry = useCallback(() => {
    setProfileState(null);
    setGoalsState(null);
    setSessionState(null);
    setListenerError(null);
    setVersion((current) => current + 1);
  }, []);

  const regularGoals = useMemo(
    () => (goals ?? []).filter((goal) => goal.period !== "primary"),
    [goals],
  );

  const goalsWithProgress = useMemo<GoalWithProgress[]>(() => {
    if (timezone === null || weekStart === null) {
      return [];
    }

    return regularGoals.map((goal) => ({
      goal,
      progress: goalProgress(goal, sessions, now, timezone, weekStart),
    }));
  }, [regularGoals, sessions, now, timezone, weekStart]);

  const primaryGoal =
    (goals ?? []).find((goal) => goal.period === "primary") ?? null;

  const primary = useMemo<PrimaryProgress | null>(() => {
    if (!primaryGoal || timezone === null || weekStart === null) {
      return null;
    }

    return {
      goal: primaryGoal,
      progress: goalProgress(primaryGoal, sessions, now, timezone, weekStart),
    };
  }, [primaryGoal, sessions, now, timezone, weekStart]);

  const goalsReady = goals !== null && (goals.length === 0 || sessionsLoaded);
  const error = listenerError ?? profileError;
  const status: GoalProgressStatus =
    error !== null
      ? "error"
      : uid !== null && profile !== null && goalsReady
        ? "ready"
        : "loading";

  return {
    status,
    goals: status === "ready" ? goalsWithProgress : [],
    primary: status === "ready" ? primary : null,
    error,
    retry,
  };
}
