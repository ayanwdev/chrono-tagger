"use client";

import { memo, type ReactNode } from "react";
import { ContentBadge } from "@/components/content/content-badge";
import { ContentRow } from "@/components/content/content-row";
import type { ItemLookupMap, ItemLookups } from "@/lib/hooks/use-item-lookups";
import { zonedDayKey } from "@/lib/goal-utils";
import { formatDuration } from "@/lib/format";
import type { Session } from "@/lib/managers/session";

const formatterCache = new Map<string, Map<string, Intl.DateTimeFormat>>();

function formatter(
  timezone: string,
  options: Intl.DateTimeFormatOptions,
  key: string,
): Intl.DateTimeFormat {
  let byKey = formatterCache.get(timezone);

  if (!byKey) {
    byKey = new Map();
    formatterCache.set(timezone, byKey);
  }

  let instance = byKey.get(key);

  if (!instance) {
    instance = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      ...options,
    });
    byKey.set(key, instance);
  }

  return instance;
}

/** `1H 23M`, with sub-minute sessions shown in seconds. */
export function formatSessionDuration(sec: number): string {
  return sec < 60 ? `${sec}S` : formatDuration(sec);
}

/** `OCT 20 · 10:45 AM – 12:08 PM`, both dates at midnight, year when needed. */
export function formatSessionRange(
  session: Session,
  timezone: string,
  now = new Date(),
): string {
  const startedDay = zonedDayKey(session.startedAt, timezone);
  const endedDay = zonedDayKey(session.endedAt, timezone);
  const currentYear = zonedDayKey(now, timezone).slice(0, 4);
  const showYear = startedDay.slice(0, 4) !== currentYear;
  const crossesMidnight = startedDay !== endedDay;

  const dayFormat = formatter(
    timezone,
    showYear
      ? { month: "short", day: "2-digit", year: "numeric" }
      : { month: "short", day: "2-digit" },
    showYear ? "dayYear" : "day",
  );
  const timeFormat = formatter(
    timezone,
    { hour: "numeric", minute: "2-digit", hour12: true },
    "time",
  );

  const startDay = dayFormat.format(session.startedAt).toUpperCase();
  const endDay = dayFormat.format(session.endedAt).toUpperCase();
  const startTime = timeFormat.format(session.startedAt).toUpperCase();
  const endTime = timeFormat.format(session.endedAt).toUpperCase();

  if (crossesMidnight) {
    return `${startDay} ${startTime} – ${endDay} ${endTime}`;
  }

  return `${startDay} · ${startTime} – ${endTime}`;
}

function lookupEntry(
  map: ItemLookupMap,
  status: ItemLookups["status"][keyof ItemLookups["status"]],
  id: string,
): { name: string; color?: string } {
  const item = map.get(id);

  if (item) {
    return item;
  }

  return { name: status === "error" ? "?" : "DELETED" };
}

function GroupLine({
  label,
  ids,
  map,
  status,
}: {
  label: string;
  ids: string[];
  map: ItemLookupMap;
  status: ItemLookups["status"][keyof ItemLookups["status"]];
}) {
  if (ids.length === 0) {
    return null;
  }

  return (
    <span className="flex min-w-0 items-center gap-2 text-xs uppercase">
      <span className="shrink-0 text-foreground/50">{label}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        {ids.map((id) => {
          const item = lookupEntry(map, status, id);

          return (
            <span
              key={id}
              className="flex max-w-[16ch] min-w-0 items-center gap-1"
              title={item.name}
            >
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 border border-foreground/40"
                style={item.color ? { backgroundColor: item.color } : undefined}
              />
              <span className="min-w-0 truncate">{item.name}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

type StatsSessionEntryProps = {
  session: Session;
  lookups: ItemLookups;
  timezone: string;
  onEdit: () => void;
  onDelete: () => void;
};

function StatsSessionEntryComponent({
  session,
  lookups,
  timezone,
  onEdit,
  onDelete,
}: StatsSessionEntryProps) {
  const hasItems =
    session.projectIds.length > 0 ||
    session.tagIds.length > 0 ||
    session.bookIds.length > 0;

  const subtitle: ReactNode = (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="truncate whitespace-nowrap">
        {formatSessionRange(session, timezone)}
      </span>
      {session.counted ? null : (
        <ContentBadge variant="outline">not counted</ContentBadge>
      )}
      {session.pausedSec > 0 ? (
        <span className="text-foreground/50">
          paused {formatSessionDuration(session.pausedSec)}
        </span>
      ) : null}
    </span>
  );

  const details: ReactNode = (
    <span className="flex flex-col gap-1">
      <GroupLine
        label="[project]"
        ids={session.projectIds}
        map={lookups.projects}
        status={lookups.status.projects}
      />
      <GroupLine
        label="[tags]"
        ids={session.tagIds}
        map={lookups.tags}
        status={lookups.status.tags}
      />
      <GroupLine
        label="[books]"
        ids={session.bookIds}
        map={lookups.books}
        status={lookups.status.books}
      />
      {hasItems ? null : (
        <span className="text-xs text-foreground/60 uppercase">untagged</span>
      )}
    </span>
  );

  return (
    <ContentRow
      hideColor
      title={formatSessionDuration(session.durationSec)}
      subtitle={subtitle}
      details={details}
      muted={!session.counted}
      onOpen={onEdit}
      manage={{
        ariaLabel: "Manage session",
        items: [
          { label: "Edit", onSelect: onEdit },
          { label: "Delete", onSelect: onDelete },
        ],
      }}
    />
  );
}

export const StatsSessionEntry = memo(StatsSessionEntryComponent);
