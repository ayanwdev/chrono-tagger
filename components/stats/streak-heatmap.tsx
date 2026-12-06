"use client";

import { cn } from "cn";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStreakContext } from "@/components/streak-provider";
import { focusRing } from "@/components/ui";
import { weekdayOfKey } from "@/lib/day-utils";
import { formatDuration } from "@/lib/format";
import { addDaysToKey, type WeekStart } from "@/lib/goal-utils";
import { isDayMet } from "@/lib/streak-utils";

const WINDOW_DAYS = 365;

/** Sunday-first, the same order as `Date.getUTCDay()`. */
const WEEKDAYS: WeekStart[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const WEEKDAY_LABELS: Record<WeekStart, string> = {
  mon: "MON",
  tue: "TUE",
  wed: "WED",
  thu: "THU",
  fri: "FRI",
  sat: "SAT",
  sun: "SUN",
};

const MONTH_LABELS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
];

/** Three evenly spaced day labels, the same rows for every `weekStart`. */
const LABEL_ROWS = [0, 2, 4];

// Same palette as the activity chart: the chart draws its bars with
// `var(--foreground)` and its gridlines at 15% of it, so the heatmap steps the
// same token instead of fixed zinc shades. That keeps the scale monotonic in
// both themes and makes L4 the exact bar colour.
const LEVEL_CLASS = [
  "border border-foreground/15 bg-transparent",
  "border border-transparent bg-foreground/20",
  "border border-transparent bg-foreground/40",
  "border border-transparent bg-foreground/65",
  "border border-transparent bg-foreground",
] as const;

type HeatmapDay = {
  totalSec: number;
  sessionCount: number;
  requiredSec?: number;
};

type HeatmapCell = {
  key: string;
  future: boolean;
  day?: HeatmapDay;
  rest: boolean;
  met: boolean;
  totalSec: number;
  sessionCount: number;
  level: 0 | 1 | 2 | 3 | 4;
};

type Tip = {
  key: string;
  left: number;
  top: number;
  placement: "above" | "below";
};

type StreakHeatmapProps = {
  /**
   * Day keys with counted sessions in the dashboard window, or `null` while the
   * stats query is still loading.
   */
  recentActiveDays?: string[] | null;
  /** Whether any counted session exists in the full heatmap window. */
  hasActivityInWindow?: boolean | null;
};

function keyToUtcMs(key: string): number {
  const [year, month, day] = key.split("-").map(Number);

  return Date.UTC(year, month - 1, day);
}

function weekdayIndex(key: string): number {
  return new Date(keyToUtcMs(key)).getUTCDay();
}

/** The `weekStart` weekday on or before `key`. */
function shiftBackToWeekday(key: string, weekStart: WeekStart): string {
  const back = (weekdayIndex(key) - WEEKDAYS.indexOf(weekStart) + 7) % 7;

  return addDaysToKey(key, -back);
}

function daysBetween(from: string, to: string): number {
  return Math.round((keyToUtcMs(to) - keyToUtcMs(from)) / 86_400_000);
}

function monthLabel(key: string): string {
  return MONTH_LABELS[Number(key.slice(5, 7)) - 1];
}

/**
 * Intensity at the day's own `requiredSec` snapshot. The `< 1` branch also
 * covers the 0.75–1 band the source scale leaves open.
 */
function levelFor(
  day: HeatmapDay | undefined,
  ratio: number,
): HeatmapCell["level"] {
  if (!day || ratio === 0) {
    return 0;
  }

  if (ratio >= 1) {
    return 4;
  }

  if (ratio < 0.25) {
    return 1;
  }

  if (ratio < 0.5) {
    return 2;
  }

  return 3;
}

function cellState(cell: HeatmapCell): string {
  if (cell.met) {
    return cell.rest ? "met, rest day" : "met";
  }

  if (cell.rest) {
    return "rest day";
  }

  return cell.day ? "not met" : "no sessions";
}

function cellLabel(cell: HeatmapCell): string {
  if (!cell.day) {
    return cell.rest
      ? `${cell.key}: no sessions, rest day`
      : `${cell.key}: no sessions`;
  }

  const sessions = `${cell.sessionCount} session${cell.sessionCount === 1 ? "" : "s"}`;

  return `${cell.key}: ${formatDuration(cell.totalSec).toLowerCase()}, ${sessions}, ${cellState(cell)}`;
}

function badgeLabel(cell: HeatmapCell): string {
  if (cell.met) {
    return cell.rest ? "MET · REST" : "MET";
  }

  return cell.rest ? "REST DAY" : "NOT MET";
}

function HeatmapCellView({
  cell,
  onShow,
  onHide,
}: {
  cell: HeatmapCell;
  onShow: (key: string, element: HTMLElement) => void;
  onHide: () => void;
}) {
  if (cell.future) {
    return (
      <div
        role="gridcell"
        aria-hidden="true"
        className="size-2.5 shrink-0 md:size-3"
      />
    );
  }

  // A missed rest day reads as neutral: the L0 frame plus a `·`, even when
  // some time was logged, so it never looks like a broken streak.
  const level = cell.rest && !cell.met ? 0 : cell.level;

  return (
    <button
      type="button"
      role="gridcell"
      aria-label={cellLabel(cell)}
      // TODO(extension): navigate to /sessions?date=YYYY-MM-DD
      onMouseEnter={(event) => onShow(cell.key, event.currentTarget)}
      onMouseLeave={onHide}
      onFocus={(event) => onShow(cell.key, event.currentTarget)}
      onBlur={onHide}
      className={cn(
        "flex size-2.5 shrink-0 cursor-default items-center justify-center p-0 text-[10px] leading-none md:size-3",
        LEVEL_CLASS[level],
        focusRing,
      )}
    >
      {cell.rest && !cell.met ? <span className="text-zinc-600">·</span> : null}
    </button>
  );
}

function Legend() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-center justify-end gap-2 text-[10px] text-foreground/60 uppercase"
    >
      <span>LESS</span>
      {LEVEL_CLASS.map((level) => (
        <span key={level} className="flex h-6 w-11 items-center justify-center">
          <span className={cn("size-2.5 md:size-3", level)} />
        </span>
      ))}
      <span>MORE</span>
      <span className="flex h-6 w-11 items-center justify-center">
        <span className="flex size-2.5 items-center justify-center border border-foreground/15 text-zinc-600 md:size-3">
          ·
        </span>
      </span>
    </div>
  );
}

export function StreakHeatmap({
  hasActivityInWindow = null,
  recentActiveDays = null,
}: StreakHeatmapProps) {
  const streak = useStreakContext();
  const { days, settings, todayKey } = streak;
  // `weekStart` is null only until the profile read resolves; the grid needs a
  // concrete order, so match `useProfileTimezone`'s own fallback.
  const weekStart = streak.weekStart ?? "mon";
  const [tip, setTip] = useState<Tip | null>(null);
  const [repairing, setRepairing] = useState(false);
  const [repairError, setRepairError] = useState<string | null>(null);
  const autoRepairRef = useRef(false);
  const { rebuildDays } = streak;

  const show = useCallback((key: string, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const placement = rect.top < 140 ? "below" : "above";
    const left = Math.min(
      Math.max(rect.left + rect.width / 2, 120),
      window.innerWidth - 120,
    );

    setTip({
      key,
      left,
      top: placement === "above" ? rect.top - 6 : rect.bottom + 6,
      placement,
    });
  }, []);

  const hide = useCallback(() => setTip(null), []);

  const repair = useCallback(async () => {
    if (repairing) {
      return;
    }

    setRepairing(true);
    setRepairError(null);

    try {
      await rebuildDays({ fillMissingDay: true });
    } catch (err) {
      setRepairError(
        err instanceof Error && err.message
          ? err.message
          : "Could not build the day totals.",
      );
    } finally {
      setRepairing(false);
    }
  }, [rebuildDays, repairing]);

  const heatmap = useMemo(() => {
    if (todayKey === null) {
      return null;
    }

    const windowStart = addDaysToKey(todayKey, -(WINDOW_DAYS - 1));
    const gridStart = shiftBackToWeekday(windowStart, weekStart);
    const weeks = Math.ceil((daysBetween(gridStart, todayKey) + 1) / 7);
    const byKey = new Map<string, HeatmapCell>();
    const columns: HeatmapCell[][] = [];
    let metCount = 0;
    let restMissedCount = 0;
    let partialCount = 0;
    let hasDay = false;

    for (let column = 0; column < weeks; column += 1) {
      const cells: HeatmapCell[] = [];

      for (let row = 0; row < 7; row += 1) {
        const key = addDaysToKey(gridStart, column * 7 + row);
        const future = key > todayKey;
        const day = days.get(key);
        const required = day?.requiredSec ?? settings.minSec;
        const ratio = day ? day.totalSec / required : 0;
        const rest = settings.restWeekdays.includes(weekdayOfKey(key));
        const met = isDayMet(day, settings.minSec);
        const inWindow = key >= windowStart && !future;
        const cell: HeatmapCell = {
          key,
          future,
          day,
          rest,
          met,
          totalSec: day?.totalSec ?? 0,
          sessionCount: day?.sessionCount ?? 0,
          level: future ? 0 : levelFor(day, ratio),
        };

        if (inWindow) {
          hasDay = hasDay || day !== undefined;

          if (met) {
            metCount += 1;
          } else if (rest) {
            restMissedCount += 1;
          } else if (day && day.totalSec > 0 && day.totalSec < required) {
            partialCount += 1;
          }
        }

        byKey.set(key, cell);
        cells.push(cell);
      }

      columns.push(cells);
    }

    return {
      columns,
      byKey,
      metCount,
      restMissedCount,
      partialCount,
      hasDay,
    };
  }, [days, settings.minSec, settings.restWeekdays, todayKey, weekStart]);

  // Pre-streak accounts have real sessions but no `days` docs, so the graph
  // would look empty (or undercounted) forever. The backfill is idempotent and
  // bounded to the streak window, so run it once automatically; a failure falls
  // back to the manual button below.
  const seededDays = days;
  const missingRecentDay =
    recentActiveDays !== null &&
    recentActiveDays.some((key) => !seededDays.has(key));
  const outOfSync =
    streak.status === "ready" &&
    heatmap !== null &&
    hasActivityInWindow === true &&
    (!heatmap.hasDay || missingRecentDay);

  useEffect(() => {
    if (!outOfSync || autoRepairRef.current) {
      return;
    }

    autoRepairRef.current = true;
    void repair();
  }, [outOfSync, repair]);

  const rowLabels = LABEL_ROWS.map((row) => {
    const day = WEEKDAYS[(WEEKDAYS.indexOf(weekStart) + row) % 7];

    return { row, label: WEEKDAY_LABELS[day] };
  });

  if (streak.status === "error") {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-xs text-foreground/60 uppercase">
          COULD NOT LOAD STREAK DATA.
        </p>
        <button
          type="button"
          onClick={streak.retry}
          className={cn(
            "self-start border border-foreground/20 px-2 py-1 text-xs uppercase hover:bg-foreground hover:text-background",
            focusRing,
          )}
        >
          RETRY
        </button>
      </div>
    );
  }

  if (streak.status === "loading" || !heatmap) {
    return (
      <div className="flex min-h-[12.5rem] flex-col gap-2" aria-busy="true">
        <p className="text-xs text-foreground/60 uppercase">LOADING...</p>
      </div>
    );
  }

  const { columns, byKey, metCount, restMissedCount, partialCount, hasDay } =
    heatmap;
  const tipCell = tip ? byKey.get(tip.key) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <p className="[scrollbar-width:thin] overflow-x-auto text-xs whitespace-nowrap text-foreground/60 uppercase">
        {WINDOW_DAYS} DAYS · {metCount} MET · {restMissedCount} REST ·{" "}
        {partialCount} PARTIAL
        {streak.capped ? " · 400+" : ""}
      </p>

      <div className="overflow-x-auto" style={{ scrollbarWidth: "thin" }}>
        <div className="flex w-max gap-1">
          <div
            aria-hidden="true"
            className="sticky left-0 z-10 flex shrink-0 flex-col gap-[2px] bg-background pr-1"
          >
            <div className="h-4" />
            {Array.from({ length: 7 }, (_, row) => {
              const label = rowLabels.find((item) => item.row === row);

              return (
                <div
                  key={row}
                  className="flex h-2.5 items-center text-[11px] leading-none text-foreground/60 md:h-3"
                >
                  {label?.label}
                </div>
              );
            })}
          </div>

          <div>
            <div className="sticky top-0 z-10 mb-[2px] flex gap-[2px] bg-background">
              {columns.map((cells, column) => {
                const first = cells[0].key;
                const previous =
                  column === 0 ? null : columns[column - 1][0].key;
                const changed =
                  previous === null ||
                  first.slice(0, 7) !== previous.slice(0, 7);

                return (
                  <div
                    key={first}
                    aria-hidden="true"
                    className="w-2.5 shrink-0 overflow-visible text-[11px] leading-none whitespace-nowrap text-foreground/60 md:w-3"
                  >
                    {changed ? monthLabel(first) : ""}
                  </div>
                );
              })}
            </div>

            <div
              role="grid"
              aria-label="365 day streak heatmap"
              className="flex gap-[2px]"
            >
              {columns.map((cells) => (
                <div
                  key={cells[0].key}
                  role="row"
                  className="flex flex-col gap-[2px]"
                >
                  {cells.map((cell) => (
                    <HeatmapCellView
                      key={cell.key}
                      cell={cell}
                      onShow={show}
                      onHide={hide}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Legend />

      {!hasDay && !outOfSync && hasActivityInWindow === false ? (
        <p className="text-xs text-foreground/60 uppercase">
          NO SESSIONS IN THE LAST {WINDOW_DAYS} DAYS. START THE TIMER TO FILL
          THIS IN.
        </p>
      ) : null}

      {outOfSync && (repairing || repairError) ? (
        <div className="flex flex-col gap-2 border-t border-foreground/20 pt-3">
          <p className="text-xs text-foreground/60 uppercase">
            {repairError
              ? "COULD NOT BUILD YOUR DAY TOTALS."
              : "BUILDING DAY TOTALS FROM YOUR PAST SESSIONS..."}
          </p>
          {repairError ? (
            <button
              type="button"
              onClick={() => void repair()}
              disabled={repairing}
              className={cn(
                "min-h-11 cursor-pointer self-start border border-foreground/20 px-2 py-1 text-xs uppercase hover:bg-foreground hover:text-background disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0",
                focusRing,
              )}
            >
              RETRY
            </button>
          ) : null}
          {repairError ? (
            <p className="text-xs text-red-600 uppercase dark:text-red-400">
              {repairError}
            </p>
          ) : null}
        </div>
      ) : null}

      {tip && tipCell ? (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none fixed z-50 flex w-max max-w-56 flex-col gap-1 border border-foreground bg-background p-2 text-xs leading-tight text-foreground uppercase",
            tip.placement === "above"
              ? "-translate-x-1/2 -translate-y-full"
              : "-translate-x-1/2",
          )}
          style={{ left: tip.left, top: tip.top }}
        >
          <span className="text-foreground/60">{tipCell.key}</span>
          <span>
            {formatDuration(tipCell.totalSec)} · {tipCell.sessionCount} SESSION
            {tipCell.sessionCount === 1 ? "" : "S"}
          </span>
          <span className="self-start border border-foreground/40 px-1">
            {badgeLabel(tipCell)}
          </span>
        </div>
      ) : null}
    </div>
  );
}
