"use client";

import { fromZonedTime } from "date-fns-tz";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDateInTimezone } from "@/lib/format";
import { createBookManager, type Book } from "@/lib/managers/book";
import { createCategoryManager, type Category } from "@/lib/managers/category";
import { createProjectManager, type Project } from "@/lib/managers/project";
import {
  createSessionManager,
  type Cursor,
  type Session,
} from "@/lib/managers/session";
import { createTagManager, type Tag } from "@/lib/managers/tag";

export const DASHBOARD_DAYS = 30;
export const UNCATEGORIZED_COLOR = "#71717B";

const UNCATEGORIZED = "UNCATEGORIZED";
const UNASSIGNED = "UNASSIGNED";
const MAX_SESSIONS = 5000;
const LOG_PAGE_SIZE = 20;

export type DailyActivity = {
  date: string;
  durationSec: number;
};

export type DistributionSlice = {
  name: string;
  durationSec: number;
  color: string;
};

export type TopProject = {
  name: string;
  durationSec: number;
  color: string;
} | null;

export type DashboardData = {
  totalDurationSec: number;
  dailyAverageSec: number;
  sessionCount: number;
  dailyActivity: DailyActivity[];
  categoryDistribution: DistributionSlice[];
  projectDistribution: DistributionSlice[];
  topProject: TopProject;
  tags: Tag[];
  categories: Category[];
  books: Book[];
  projects: Project[];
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

function addDuration(
  buckets: Map<string, DistributionSlice>,
  name: string,
  color: string,
  durationSec: number,
) {
  const existing = buckets.get(name);

  if (existing) {
    existing.durationSec += durationSec;
    return;
  }

  buckets.set(name, { name, durationSec, color });
}

function sortSlices(
  buckets: Map<string, DistributionSlice>,
): DistributionSlice[] {
  return [...buckets.values()].sort(
    (a, b) => b.durationSec - a.durationSec || a.name.localeCompare(b.name),
  );
}

function aggregate(
  sessions: Session[],
  timezone: string,
  categories: Category[],
  projects: Project[],
): Pick<
  DashboardData,
  | "totalDurationSec"
  | "dailyAverageSec"
  | "sessionCount"
  | "dailyActivity"
  | "categoryDistribution"
  | "projectDistribution"
  | "topProject"
> {
  const dateKeys = dateKeysForWindow(timezone);
  const daily = new Map(dateKeys.map((date) => [date, 0]));
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const projectById = new Map(projects.map((project) => [project.id, project]));
  const categoryBuckets = new Map<string, DistributionSlice>();
  const projectBuckets = new Map<string, DistributionSlice>();
  let totalDurationSec = 0;

  for (const session of sessions) {
    const date = formatDateInTimezone(session.startedAt, timezone);

    if (daily.has(date)) {
      daily.set(date, (daily.get(date) ?? 0) + session.durationSec);
    }

    totalDurationSec += session.durationSec;

    const sessionCategories = new Map<string, DistributionSlice>();

    for (const categoryId of new Set(session.categoryIds)) {
      const category = categoryById.get(categoryId);

      sessionCategories.set(category?.name ?? UNCATEGORIZED, {
        name: category?.name ?? UNCATEGORIZED,
        color: category?.color || UNCATEGORIZED_COLOR,
        durationSec: 0,
      });
    }

    if (sessionCategories.size === 0) {
      sessionCategories.set(UNCATEGORIZED, {
        name: UNCATEGORIZED,
        color: UNCATEGORIZED_COLOR,
        durationSec: 0,
      });
    }

    for (const category of sessionCategories.values()) {
      addDuration(
        categoryBuckets,
        category.name,
        category.color,
        session.durationSec,
      );
    }

    const sessionProjects = new Map<string, DistributionSlice>();

    for (const projectId of new Set(session.projectIds)) {
      const project = projectById.get(projectId);

      sessionProjects.set(project?.name ?? UNASSIGNED, {
        name: project?.name ?? UNASSIGNED,
        color: project?.color || UNCATEGORIZED_COLOR,
        durationSec: 0,
      });
    }

    if (sessionProjects.size === 0) {
      sessionProjects.set(UNASSIGNED, {
        name: UNASSIGNED,
        color: UNCATEGORIZED_COLOR,
        durationSec: 0,
      });
    }

    for (const project of sessionProjects.values()) {
      addDuration(
        projectBuckets,
        project.name,
        project.color,
        session.durationSec,
      );
    }
  }

  const projectDistribution = sortSlices(projectBuckets);
  const topProject =
    projectDistribution.find((project) => project.name !== UNASSIGNED) ?? null;

  return {
    totalDurationSec,
    dailyAverageSec: Math.round(totalDurationSec / DASHBOARD_DAYS),
    sessionCount: sessions.length,
    dailyActivity: dateKeys.map((date) => ({
      date,
      durationSec: daily.get(date) ?? 0,
    })),
    categoryDistribution: sortSlices(categoryBuckets),
    projectDistribution,
    topProject,
  };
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
      sessions: createSessionManager(uid),
      tags: createTagManager(uid),
      categories: createCategoryManager(uid),
      books: createBookManager(uid),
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

        const [sessionResult, tags, categories, books, projects] =
          await Promise.all([
            managers.sessions.listSessionsInRange(
              { from: startDate, countedOnly: true },
              { maxDocs: MAX_SESSIONS },
            ),
            managers.tags.listTags(),
            managers.categories.listCategories(),
            managers.books.listBooks(),
            managers.projects.listProjects({ status: "all", sortBy: "name" }),
          ]);

        if (request !== requestId.current) {
          return;
        }

        const aggregates = aggregate(
          sessionResult.sessions,
          timezone,
          categories,
          projects,
        );

        setData({
          ...aggregates,
          tags,
          categories,
          books,
          projects,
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

export function useSessionLog(uid: string | null, enabled: boolean) {
  const manager = useMemo(
    () => (uid ? createSessionManager(uid) : null),
    [uid],
  );
  const [sessions, setSessions] = useState<Session[]>([]);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const loadFirstPage = useCallback(() => {
    if (!manager || !enabled) {
      return;
    }

    const request = ++requestId.current;

    void (async () => {
      setLoading(true);
      setError(null);

      try {
        const page = await manager.listSessions({ limit: LOG_PAGE_SIZE });

        if (request !== requestId.current) {
          return;
        }

        setSessions(page.sessions);
        setCursor(page.nextCursor);
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your sessions."));
        setLoading(false);
      }
    })();
  }, [enabled, manager]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    loadFirstPage();

    return () => {
      requestId.current += 1;
    };
  }, [enabled, loadFirstPage]);

  const loadMore = useCallback(() => {
    if (!manager || cursor === null || loadingMore) {
      return;
    }

    const request = requestId.current;

    void (async () => {
      setLoadingMore(true);
      setError(null);

      try {
        const page = await manager.listSessions({
          limit: LOG_PAGE_SIZE,
          cursor,
        });

        if (request !== requestId.current) {
          return;
        }

        setSessions((current) => [...current, ...page.sessions]);
        setCursor(page.nextCursor);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load more sessions."));
      } finally {
        if (request === requestId.current) {
          setLoadingMore(false);
        }
      }
    })();
  }, [cursor, loadingMore, manager]);

  return {
    sessions,
    loading,
    loadingMore,
    error,
    hasMore: cursor !== null,
    loadMore,
    reload: loadFirstPage,
  };
}
