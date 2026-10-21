"use client";

import { Checkbox, Field } from "@headlessui/react";
import { cn } from "cn";
import { focusRing } from "@/app/tags/_components/ui";
import { formatDateInTimezone } from "@/lib/format";

export type PanelRowProps = {
  name: string;
  secondary?: string;
  color?: string;
  lastUsedAt: Date | null;
  timezone?: string | null;
  selected: boolean;
  disabled: boolean;
  onToggle: () => void;
};

function resolveTimezone(timezone?: string | null): string {
  return timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function formatLastUsed(
  date: Date | null,
  timezone?: string | null,
): string {
  if (!date) {
    return "NEVER";
  }

  const zone = resolveTimezone(timezone);
  const now = new Date();
  const day = formatDateInTimezone(date, zone);
  const today = formatDateInTimezone(now, zone);

  if (day === today) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
      .format(date)
      .toUpperCase();
  }

  const yesterday = formatDateInTimezone(
    new Date(now.getTime() - 86_400_000),
    zone,
  );

  if (day === yesterday) {
    return "YESTERDAY";
  }

  const year = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
  });
  const sameYear = year.format(date) === year.format(now);

  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  })
    .format(date)
    .toUpperCase();
}

const SECONDARY_WIDTH = "w-[15ch]";
const LAST_USED_WIDTH = "w-[19ch]";

const ColorBox = ({ color }: { color?: string }) => (
  <span
    aria-hidden="true"
    className="h-3 w-3 shrink-0 border border-foreground/40"
    style={color ? { backgroundColor: color } : undefined}
  />
);

const LastUsed = ({
  date,
  timezone,
  className,
}: {
  date: Date | null;
  timezone?: string | null;
  className?: string;
}) => (
  <span
    className={cn(
      "shrink-0 text-right text-xs whitespace-nowrap text-foreground/60 uppercase",
      LAST_USED_WIDTH,
      className,
    )}
    title={date ? date.toLocaleString() : "Never used"}
  >
    LAST USED {formatLastUsed(date, timezone)}
  </span>
);

export const PanelRow = ({
  name,
  secondary,
  color,
  lastUsedAt,
  timezone,
  selected,
  disabled,
  onToggle,
}: PanelRowProps) => {
  return (
    <Field
      disabled={disabled}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled) {
          onToggle();
        }
      }}
      className={cn(
        "flex min-h-11 flex-col gap-1 px-2 py-2 text-sm outline-1 -outline-offset-1 outline-transparent md:flex-row md:items-center md:gap-3",
        disabled
          ? "cursor-not-allowed opacity-50"
          : "cursor-pointer hover:outline-foreground/40 has-[:focus-visible]:outline-foreground",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <Checkbox
          checked={selected}
          onChange={onToggle}
          disabled={disabled}
          aria-label={name}
          onClick={(event) => event.stopPropagation()}
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center border border-foreground/50 bg-transparent data-checked:border-foreground data-checked:bg-foreground",
            focusRing,
          )}
        >
          {({ checked }) => (
            <svg
              aria-hidden="true"
              viewBox="0 0 12 12"
              fill="none"
              className={cn(
                "h-3 w-3 text-background",
                checked ? "visible" : "invisible",
              )}
            >
              <path
                d="M2 6.5 4.5 9 10 3"
                stroke="currentColor"
                strokeWidth="1.5"
              />
            </svg>
          )}
        </Checkbox>
        <ColorBox color={color} />
        <span className="min-w-0 flex-1 truncate uppercase" title={name}>
          {name}
        </span>
      </div>

      <span
        className={cn(
          "hidden shrink-0 truncate text-left text-foreground/60 uppercase md:inline",
          SECONDARY_WIDTH,
        )}
        title={secondary ?? undefined}
      >
        {secondary}
      </span>

      <div className="flex min-w-0 items-center gap-2 pl-12 md:hidden">
        <span
          className="min-w-0 flex-1 truncate text-foreground/60 uppercase"
          title={secondary ?? undefined}
        >
          {secondary}
        </span>
        <LastUsed date={lastUsedAt} timezone={timezone} />
      </div>

      <LastUsed
        date={lastUsedAt}
        timezone={timezone}
        className="hidden md:inline"
      />
    </Field>
  );
};
