"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { rangeToWindow, type StatsRange } from "@/lib/stats-range";
import {
  createSessionManager,
  type Session,
  type SessionError,
} from "@/lib/managers/session";
import type { ItemLookups } from "@/lib/hooks/use-item-lookups";
import { sessionMatchesQuery } from "@/lib/session-search";

export const LOG_PAGE_SIZE = 50;
export const LOG_LIMIT = 2000;

export type CountedFilter = "all" | "counted" | "not-counted";

type LogState = {
  key: string;
  sessions: Session[];
};

function errorText(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Could not load your sessions.";
}

type UseStatsLogOptions = {
  uid: string | null;
  timezone: string;
  lookups: ItemLookups;
  range: StatsRange;
  counted: CountedFilter;
  query: string;
  enabled: boolean;
};

/**
 * Live range subscription for the stats log. Sessions saved by the timer or the
 * form arrive without a refetch; search, the counted filter and paging happen
 * in memory so they cover the whole range.
 */
export function useStatsLog({
  uid,
  timezone,
  lookups,
  range,
  counted,
  query,
  enabled,
}: UseStatsLogOptions) {
  const [now] = useState(() => new Date());
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<LogState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paging, setPaging] = useState({
    key: "",
    count: LOG_PAGE_SIZE,
  });

  const rangeWindow = useMemo(
    () => rangeToWindow(range, now, timezone),
    [range, now, timezone],
  );
  const windowKey = `${rangeWindow.from.getTime()}|${rangeWindow.to?.getTime() ?? "inf"}`;

  useEffect(() => {
    if (!enabled || !uid) {
      return;
    }

    const manager = createSessionManager(uid, timezone);
    const from = new Date(rangeWindow.from);
    const to = rangeWindow.to ? new Date(rangeWindow.to) : undefined;

    const unsubscribe = manager.subscribeSessions(
      to ? { from, to } : { from },
      (sessions) => {
        setState({ key: windowKey, sessions });
        setError(null);
      },
      (sessionError: SessionError) => {
        setError(errorText(sessionError));
      },
    );

    return () => {
      unsubscribe();
    };
  }, [uid, timezone, enabled, rangeWindow, windowKey, version]);

  const sessions = state?.key === windowKey ? state.sessions : null;

  const filtered = useMemo(() => {
    if (!sessions) {
      return [];
    }

    return sessions
      .filter((session) =>
        counted === "counted"
          ? session.counted
          : counted === "not-counted"
            ? !session.counted
            : true,
      )
      .filter((session) =>
        sessionMatchesQuery(session, query, timezone, lookups),
      )
      .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  }, [sessions, counted, query, timezone, lookups]);

  const filterKey = `${windowKey}|${counted}|${query}`;
  // Reset paging during render instead of in an effect: the count is keyed to
  // the active query, so a new filter starts from the first page.
  const visibleCount = paging.key === filterKey ? paging.count : LOG_PAGE_SIZE;

  const retry = useCallback(() => {
    setState(null);
    setError(null);
    setVersion((current) => current + 1);
  }, []);

  return {
    /** Sessions matching the search + counted filter, newest first. */
    sessions: filtered.slice(0, visibleCount),
    totalLoaded: sessions?.length ?? 0,
    /** Total matching the search + counted filter. */
    matched: filtered.length,
    loading: enabled && sessions === null && error === null,
    error,
    truncated: (sessions?.length ?? 0) >= LOG_LIMIT,
    hasMore: filtered.length > visibleCount,
    showMore: () =>
      setPaging({ key: filterKey, count: visibleCount + LOG_PAGE_SIZE }),
    retry,
  };
}
