"use client";

import { cn } from "cn";
import type { ReactNode } from "react";
import { ErrorBanner, LoadingText } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import { StreakHeatmap } from "./streak-heatmap";
import { useDashboardData, type DashboardData } from "./use-stats-data";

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
          detail={`${data.rangeStart} — ${data.rangeEnd}`}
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
  const { data, loading, error, reload } = useDashboardData(uid, timezone);

  return (
    <div className="flex flex-col gap-3">
      {loading ? <LoadingText /> : null}
      {!loading && error ? (
        <ErrorBanner message={error} onRetry={reload} />
      ) : null}
      {!loading && !error && data ? <DashboardContent data={data} /> : null}

      <ChartPanel title="streak (last 365 days)">
        <StreakHeatmap
          hasActivityInWindow={data?.hasActivityInWindow ?? null}
          recentActiveDays={data?.recentActiveDays ?? null}
        />
      </ChartPanel>
    </div>
  );
}
