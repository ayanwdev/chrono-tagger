"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  isAppRoutePath,
  useGoals,
} from "@/components/daily-goal/goal-progress-provider";
import { ProgressBar } from "@/components/progress-bar";
import { formatHoursShort } from "@/lib/format";

const DailyGoal = () => {
  const pathname = usePathname();
  const { status, primary } = useGoals();

  if (!isAppRoutePath(pathname)) {
    return null;
  }

  const loading = status === "loading";
  const error = status === "error";
  const progress = primary?.progress ?? null;
  const hasGoal = !loading && !error && progress !== null;
  const spentSec = progress?.spentSec ?? 0;
  const targetSec = progress?.targetSec ?? 0;

  const label = loading
    ? "DAILY GOAL --%"
    : error
      ? "DAILY GOAL UNAVAILABLE"
      : !hasGoal
        ? "NO DAILY GOAL"
        : `DAILY GOAL ${progress.percent}%`;

  const showValues = loading || error || hasGoal;
  const valueText = hasGoal
    ? `${formatHoursShort(spentSec)} of ${formatHoursShort(targetSec)}`
    : undefined;

  return (
    <footer className="fixed inset-x-0 bottom-0 grid grid-cols-2 items-center gap-x-4 gap-y-2 bg-slate-950 px-4 py-3 text-xs text-slate-100 md:grid-cols-[1fr_minmax(0,70%)_1fr] md:gap-4 md:px-6">
      <span className="shrink-0 md:justify-self-start">{label}</span>
      <div className="order-3 col-span-2 flex w-full items-center gap-2 md:order-none md:col-span-1">
        {!showValues ? (
          <Link
            href="/goals"
            className="flex-1 text-center uppercase outline-none hover:underline focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-slate-100"
          >
            SET ONE
          </Link>
        ) : (
          <>
            <span className="shrink-0">
              {loading || error ? "--" : formatHoursShort(spentSec)}
            </span>
            <ProgressBar
              className="flex-1"
              variant="solid"
              size="sm"
              label="Daily goal"
              valueText={valueText}
              value={hasGoal ? spentSec : 0}
              max={hasGoal ? targetSec : 0}
              loading={loading}
            />
            <span className="shrink-0">
              {loading || error ? "--" : formatHoursShort(targetSec)}
            </span>
          </>
        )}
      </div>
      {/* TODO(streak manager): replace the placeholder with live streak data. */}
      <span className="order-2 shrink-0 justify-self-end md:order-none">
        STREAK 7d (GOAL 30d)
      </span>
    </footer>
  );
};

export default DailyGoal;
