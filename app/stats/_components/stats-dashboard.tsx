"use client";

import { Tab, TabGroup, TabList, TabPanel, TabPanels } from "@headlessui/react";
import { cn } from "cn";
import { useMemo, useState, type ReactNode } from "react";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
  quietButtonClassName,
} from "@/app/tags/_components/ui";
import { ContentBadge } from "@/components/content/content-badge";
import { formatDuration } from "@/lib/format";
import type { Book } from "@/lib/managers/book";
import type { Project } from "@/lib/managers/project";
import type { Session } from "@/lib/managers/session";
import type { Tag } from "@/lib/managers/tag";
import { ActivityChart } from "./charts/activity-chart";
import { DistributionChart } from "./charts/distribution-chart";
import {
  useDashboardData,
  useSessionLog,
  type DashboardData,
} from "./use-stats-data";

const tabClassName = ({ selected }: { selected: boolean }) =>
  cn(
    "flex flex-1 cursor-pointer items-center justify-center gap-1 p-2 text-center uppercase transition-colors",
    selected
      ? "bg-foreground text-background"
      : "text-foreground hover:bg-foreground/10",
    focusRing,
  );

const dateFormatterCache = new Map<string, Intl.DateTimeFormat>();

function formatSessionDate(date: Date, timezone: string): string {
  let formatter = dateFormatterCache.get(timezone);

  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    dateFormatterCache.set(timezone, formatter);
  }

  return formatter.format(date).replace(",", "").toUpperCase();
}

function formatLogDuration(sec: number): string {
  return sec < 60 ? `${sec}S` : formatDuration(sec);
}

function SummaryCard({
  label,
  value,
  detail,
  compact = false,
}: {
  label: string;
  value: string;
  detail?: string;
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border border-foreground/20 p-3">
      <span className="text-xs text-foreground/60 uppercase">{label}</span>
      <span
        className={cn(
          "truncate font-medium uppercase",
          compact ? "text-lg md:text-xl" : "text-2xl md:text-3xl",
        )}
        title={value}
      >
        {value}
      </span>
      {detail ? (
        <span className="truncate text-xs text-foreground/60 uppercase">
          {detail}
        </span>
      ) : null}
    </div>
  );
}

function ChartPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2 border border-foreground/20 p-3">
      <h2 className="text-xs text-foreground/60 uppercase">{title}</h2>
      {children}
    </section>
  );
}

function DashboardContent({ data }: { data: DashboardData }) {
  const topProject = data.topProject;
  const rangeStart = data.dailyActivity[0]?.date;
  const rangeEnd = data.dailyActivity[data.dailyActivity.length - 1]?.date;

  return (
    <div className="flex flex-col gap-3">
      {data.truncated ? (
        <p className="border border-foreground/20 p-2 text-xs text-foreground/60 uppercase">
          Showing the first 5,000 sessions in this period.
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="total time (30d)"
          value={formatDuration(data.totalDurationSec)}
          detail={
            rangeStart && rangeEnd ? `${rangeStart} — ${rangeEnd}` : undefined
          }
        />
        <SummaryCard
          label="daily average"
          value={formatDuration(data.dailyAverageSec)}
          detail="over 30 days"
        />
        <SummaryCard
          label="sessions"
          value={String(data.sessionCount)}
          detail="counted sessions"
        />
        <SummaryCard
          label="top project"
          value={topProject?.name ?? "NONE"}
          detail={
            topProject
              ? formatDuration(topProject.durationSec)
              : "no project time"
          }
          compact
        />
      </div>

      <ChartPanel title="activity (last 30 days)">
        <ActivityChart data={data.dailyActivity} />
      </ChartPanel>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <ChartPanel title="category distribution">
          <DistributionChart
            data={data.categoryDistribution}
            label="Category"
          />
        </ChartPanel>
        <ChartPanel title="project distribution">
          <DistributionChart data={data.projectDistribution} label="Project" />
        </ChartPanel>
      </div>
    </div>
  );
}

type Lookups = {
  tags: Tag[];
  books: Book[];
  projects: Project[];
};

type SessionLookupMaps = {
  tags: Map<string, string>;
  books: Map<string, string>;
  projects: Map<string, string>;
};

function resolveSessionNames(
  session: Session,
  lookups?: SessionLookupMaps,
): string {
  if (!lookups) {
    return "loading selection...";
  }

  const names = [
    ...session.projectIds.map((id) => lookups.projects.get(id) ?? id),
    ...session.tagIds.map((id) => lookups.tags.get(id) ?? id),
    ...session.bookIds.map((id) => lookups.books.get(id) ?? id),
  ];

  return names.length > 0 ? names.join(", ") : "NO SELECTION";
}

function SessionLog({
  uid,
  timezone,
  lookups,
  enabled,
}: {
  uid: string;
  timezone: string;
  lookups?: Lookups;
  enabled: boolean;
}) {
  const log = useSessionLog(uid, enabled);
  const lookupMaps = useMemo<SessionLookupMaps | undefined>(() => {
    if (!lookups) {
      return undefined;
    }

    return {
      tags: new Map(lookups.tags.map((tag) => [tag.id, tag.name])),
      books: new Map(lookups.books.map((book) => [book.id, book.name])),
      projects: new Map(
        lookups.projects.map((project) => [project.id, project.name]),
      ),
    };
  }, [lookups]);

  if (!enabled) {
    return null;
  }

  if (log.loading) {
    return (
      <div className="border border-foreground/20">
        <LoadingText />
      </div>
    );
  }

  if (log.error && log.sessions.length === 0) {
    return <ErrorBanner message={log.error} onRetry={log.reload} />;
  }

  if (log.sessions.length === 0) {
    return (
      <div className="border border-foreground/20">
        <EmptyText>No sessions yet.</EmptyText>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="border border-foreground/20">
        <ul className="divide-y divide-foreground/20">
          {log.sessions.map((session) => {
            const names = resolveSessionNames(session, lookupMaps);

            return (
              <li
                key={session.id}
                className="flex flex-col gap-1 px-2 py-2 md:flex-row md:items-center md:gap-3 md:py-1.5"
              >
                <span className="shrink-0 text-xs text-foreground/60 uppercase md:w-[19ch]">
                  {formatSessionDate(session.startedAt, timezone)}
                </span>
                <span
                  className="min-w-0 flex-1 truncate text-sm uppercase"
                  title={names}
                >
                  {names}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-foreground/60 uppercase">
                  {session.counted ? null : (
                    <ContentBadge variant="outline">not counted</ContentBadge>
                  )}
                  <span>{formatLogDuration(session.durationSec)}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between gap-2 border-t border-foreground/20 p-2">
          <span className="text-xs text-foreground/60 uppercase">
            {log.sessions.length} shown
          </span>
          {log.hasMore ? (
            <button
              type="button"
              onClick={log.loadMore}
              disabled={log.loadingMore}
              className={cn(
                quietButtonClassName,
                "text-xs disabled:cursor-not-allowed disabled:opacity-50",
              )}
            >
              {log.loadingMore ? "loading..." : "load more"}
            </button>
          ) : (
            <span className="text-xs text-foreground/60 uppercase">end</span>
          )}
        </div>
      </div>

      {log.error ? (
        <ErrorBanner
          message={log.error}
          onRetry={log.hasMore ? log.loadMore : log.reload}
        />
      ) : null}
    </div>
  );
}

export function StatsDashboard({
  uid,
  timezone,
}: {
  uid: string;
  timezone: string;
}) {
  const [tabIndex, setTabIndex] = useState(0);
  const { data, loading, error, reload } = useDashboardData(uid, timezone);
  const logLookups = useMemo(
    () =>
      data
        ? {
            tags: data.tags,
            books: data.books,
            projects: data.projects,
          }
        : undefined,
    [data],
  );

  return (
    <TabGroup selectedIndex={tabIndex} onChange={setTabIndex}>
      <TabList className="flex border border-foreground/20">
        <Tab className={tabClassName}>
          dashboard{" "}
          <span className="hidden text-xs opacity-60 md:inline">[1]</span>
        </Tab>
        <Tab className={tabClassName}>
          log <span className="hidden text-xs opacity-60 md:inline">[2]</span>
        </Tab>
      </TabList>

      <TabPanels className="mt-2">
        <TabPanel className="focus:outline-none">
          {loading ? <LoadingText /> : null}
          {!loading && error ? (
            <ErrorBanner message={error} onRetry={reload} />
          ) : null}
          {!loading && !error && data ? <DashboardContent data={data} /> : null}
        </TabPanel>
        <TabPanel className="focus:outline-none">
          <SessionLog
            uid={uid}
            timezone={timezone}
            lookups={logLookups}
            enabled={tabIndex === 1}
          />
        </TabPanel>
      </TabPanels>
    </TabGroup>
  );
}
