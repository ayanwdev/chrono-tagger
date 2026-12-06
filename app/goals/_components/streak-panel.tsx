"use client";

import { Button } from "@headlessui/react";
import { useState, type ReactNode } from "react";
import { ProgressBar } from "@/components/progress-bar";
import { useStreakContext } from "@/components/streak-provider";
import { focusRing } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import type { WeekStart } from "@/lib/goal-utils";
import { STREAK_LIMITS } from "@/lib/streak-utils";
import { StreakSettingsDialog } from "./streak-settings-dialog";

const WEEKDAYS: WeekStart[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const WEEKDAY_LABELS: Record<WeekStart, string> = {
  mon: "MON",
  tue: "TUE",
  wed: "WED",
  thu: "THU",
  fri: "FRI",
  sat: "SAT",
  sun: "SUN",
};

export function restDayLabel(restWeekdays: WeekStart[]): string {
  if (restWeekdays.length === 0) {
    return "NONE";
  }

  return WEEKDAYS.filter((day) => restWeekdays.includes(day))
    .map((day) => WEEKDAY_LABELS[day])
    .join(", ");
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-xs uppercase">
      <span className="text-foreground/60">{label}</span>
      <span className="whitespace-nowrap">{children}</span>
    </div>
  );
}

export function StreakPanel() {
  const streak = useStreakContext();
  const [editing, setEditing] = useState(false);
  const ready = streak.status === "ready";
  const settings = streak.settings;
  const streakText = !ready
    ? "--"
    : streak.capped
      ? `${STREAK_LIMITS.lookbackDays}+`
      : `${streak.streak}`;

  return (
    <section
      aria-label="Streak"
      className="flex flex-col gap-2 border border-foreground/20 p-2"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs uppercase">
          {ready
            ? `STREAK ${streakText}d / ${settings.targetDays}d`
            : "STREAK --"}
        </span>
        <Button
          type="button"
          onClick={() => setEditing(true)}
          className={`px-2 py-1 text-xs text-foreground uppercase hover:outline hover:outline-1 hover:outline-offset-2 hover:outline-foreground ${focusRing}`}
        >
          EDIT
        </Button>
      </div>

      <ProgressBar
        variant="outline"
        value={ready ? streak.streak : 0}
        max={settings.targetDays}
        label="Streak"
        valueText={`${streakText} of ${settings.targetDays} days`}
        loading={!ready}
      />

      <Row label="BEST">{ready ? `${streak.best}d` : "--"}</Row>
      <Row label="ENDED">
        <span className="text-foreground/60">
          {!ready
            ? "--"
            : streak.best === 0
              ? "NONE YET"
              : (streak.bestEndedOn ?? "UNKNOWN")}
        </span>
      </Row>
      <Row label="MIN PER DAY">{formatDuration(settings.minSec)}</Row>
      <Row label="REST DAYS">
        <span className="text-foreground/60">
          {restDayLabel(settings.restWeekdays)}
        </span>
      </Row>

      {streak.status === "error" ? (
        <button
          type="button"
          onClick={streak.retry}
          className="self-start border border-red-600/60 px-2 py-1 text-xs text-red-600 uppercase hover:bg-red-600 hover:text-background dark:border-red-400/60 dark:text-red-400 dark:hover:bg-red-400"
        >
          RETRY
        </button>
      ) : null}

      <StreakSettingsDialog open={editing} onClose={() => setEditing(false)} />
    </section>
  );
}
