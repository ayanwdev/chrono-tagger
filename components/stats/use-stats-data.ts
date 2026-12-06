"use client";

import { fromZonedTime } from "date-fns-tz";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDateInTimezone } from "@/lib/format";
import { addDaysToKey } from "@/lib/goal-utils";
import { createProjectManager, type Project } from "@/lib/managers/project";
import { createSessionManager, type Session } from "@/lib/managers/session";

export const DASHBOARD_DAYS = 30;
/** The heatmap window; must match `streak-heatmap.tsx`. */
const HEATMAP_DAYS = 365;

const UNASSIGNED = "UNASSIGNED";
const MAX_SESSIONS = 5000;

export type TopProject = {
  name: string;
  durationSec: number;
} | null;

export type DashboardData = {
  totalDurationSec: number;
  dailyAverageSec: number;
  sessionCount: number;
  /**
   * Whether any counted session exists anywhere in the heatmap window. The
   * `days` collection the heatmap reads is only seeded by sessions saved
   * through the manager, so a pre-streak account can have real activity and an
   * empty graph. This flag separates that case from a genuinely empty history.
   */
  hasActivityInWindow: boolean;
  /** Distinct local day keys with counted sessions in the dashboard window. */
  recentActiveDays: string[];
  rangeStart: string;
  rangeEnd: string;
  topProject: TopProject;
  truncated: boolean;
};

function dateKeysForWindow(timezone: string): string[] {
  const today = formatDateInTimezone(new Date(), timezone);
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (DASHBOARD_DAYS - 1));

  return Array.from({ length: DASHBOARD_DAYS }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

/** Start of the heatmap window (`today - 364`), matching the streak card. */
function heatmapWindowStart(timezone: string): Date {
  const todayKey = formatDateInTimezone(new Date(), timezone);
  const startKey = addDaysToKey(todayKey, -(HEATMAP_DAYS - 1));

  return fromZonedTime(`${startKey}T00:00:00`, timezone);
}

/**
 * The longest project total in the window. A session with several projects
 * contributes its full duration to each, which matches how the summary has
 * always ranked projects.
 */
function topProjectFor(sessions: Session[], projects: Project[]): TopProject {
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const totals = new Map<string, number>();

  for (const session of sessions) {
    const ids =
      session.projectIds.length > 0 ? session.projectIds : [UNASSIGNED];

    for (const projectId of new Set(ids)) {
      const name = projectById.get(projectId)?.name ?? UNASSIGNED;

      totals.set(name, (totals.get(name) ?? 0) + session.durationSec);
    }
  }

  const ranked = [...totals.entries()]
    .filter(([name]) => name !== UNASSIGNED)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const best = ranked[0];

  return best ? { name: best[0], durationSec: best[1] } : null;
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function useDashboardData(uid: string | null, timezone: string | null) {
  const managers = useMemo(() => {
    if (!uid || !timezone) {
      return null;
    }

    return {
      sessions: createSessionManager(uid, timezone),
      projects: createProjectManager(uid, timezone),
    };
  }, [uid, timezone]);

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(() => {
    if (!managers || !timezone) {
      return;
    }

    const request = ++requestId.current;

    void (async () => {
      setLoading(true);
      setError(null);

      try {
        const dateKeys = dateKeysForWindow(timezone);
        const startDate = fromZonedTime(`${dateKeys[0]}T00:00:00`, timezone);

        const [sessionResult, projects, heatmapProbe] = await Promise.all([
          managers.sessions.listSessionsInRange(
            { from: startDate, countedOnly: true },
            { maxDocs: MAX_SESSIONS },
          ),
          managers.projects.listProjects({ status: "all", sortBy: "name" }),
          // One document is enough to know the heatmap window is not empty.
          managers.sessions.listSessionsInRange(
            {
              from: heatmapWindowStart(timezone),
              countedOnly: true,
            },
            { maxDocs: 1 },
          ),
        ]);

        if (request !== requestId.current) {
          return;
        }

        const totalDurationSec = sessionResult.sessions.reduce(
          (sum, session) => sum + session.durationSec,
          0,
        );
        const recentActiveDays = [
          ...new Set(sessionResult.sessions.map((session) => session.day)),
        ];

        setData({
          totalDurationSec,
          dailyAverageSec: Math.round(totalDurationSec / DASHBOARD_DAYS),
          sessionCount: sessionResult.sessions.length,
          hasActivityInWindow: heatmapProbe.sessions.length > 0,
          recentActiveDays,
          rangeStart: dateKeys[0],
          rangeEnd: dateKeys[dateKeys.length - 1],
          topProject: topProjectFor(sessionResult.sessions, projects),
          truncated: sessionResult.truncated,
        });
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your stats."));
        setLoading(false);
      }
    })();
  }, [managers, timezone]);

  useEffect(() => {
    load();

    return () => {
      requestId.current += 1;
    };
  }, [load]);

  return { data, loading, error, reload: load };
}
