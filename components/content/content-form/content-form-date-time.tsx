"use client";

import { Input } from "@headlessui/react";
import { cn } from "cn";
import { formatInTimeZone } from "date-fns-tz";
import { useState } from "react";
import { inputClassName } from "@/components/ui";
import { zonedDayKey, type WeekStart } from "@/lib/goal-utils";
import { formatTimeOfDay, parseTimeOfDay } from "@/lib/time-of-day";
import { zonedWallTimeToDate } from "@/lib/zoned-time";
import { ContentFormDatePicker } from "./content-form-date-picker";
import { ContentFormField } from "./content-form-field";

type ContentFormDateTimeProps = {
  label: string;
  value: Date | null;
  onChange: (value: Date | null) => void;
  timezone: string;
  /** Accepted for parity with the other forms; native date inputs use the locale. */
  weekStart: WeekStart;
  /** Latest selectable day key, `YYYY-MM-DD`. */
  maxDay?: string;
  error?: string;
  disabled?: boolean;
  id?: string;
};

function timeTextFor(value: Date | null, timezone: string): string {
  if (!value) {
    return "";
  }

  const [hour, minute] = formatInTimeZone(value, timezone, "HH:mm")
    .split(":")
    .map(Number);

  return formatTimeOfDay({ hour, minute });
}

/**
 * Day picker plus a free-form time-of-day input. Both are interpreted as
 * wall-clock values in the user's timezone, not the browser's timezone.
 *
 * The form remounts (via `key`) for each session, so local text state is only
 * seeded once; editing always flows through `onChange`.
 */
export const ContentFormDateTime = ({
  label,
  value,
  onChange,
  timezone,
  weekStart,
  maxDay,
  error,
  disabled,
  id,
}: ContentFormDateTimeProps) => {
  const [dayKey, setDayKey] = useState(() =>
    value ? zonedDayKey(value, timezone) : "",
  );
  const [timeText, setTimeText] = useState(() => timeTextFor(value, timezone));

  const parsed = parseTimeOfDay(timeText);
  const hasText = timeText.trim().length > 0;
  const timeError = hasText && parsed === null;

  const emit = (nextDayKey: string, nextTimeText: string) => {
    const next = parseTimeOfDay(nextTimeText);

    onChange(
      nextDayKey && next
        ? zonedWallTimeToDate(nextDayKey, next.hour, next.minute, timezone)
        : null,
    );
  };

  return (
    <ContentFormField
      label={label}
      error={error}
      hint={
        hasText
          ? parsed
            ? `= ${formatTimeOfDay(parsed)}`
            : "INVALID TIME. TRY 10:45 AM, 1045 OR 22:45."
          : undefined
      }
    >
      <div
        className="grid grid-cols-1 gap-2 md:grid-cols-2"
        data-week-start={weekStart}
      >
        <ContentFormDatePicker
          id={id ? `${id}-day` : undefined}
          label="DATE"
          value={dayKey}
          max={maxDay}
          disabled={disabled}
          onChange={(next) => {
            setDayKey(next);
            emit(next, timeText);
          }}
        />

        <ContentFormField
          label="TIME"
          htmlFor={id ? `${id}-time` : undefined}
          error={timeError ? "Invalid time." : undefined}
        >
          <Input
            id={id ? `${id}-time` : undefined}
            type="text"
            inputMode="text"
            value={timeText}
            disabled={disabled}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => {
              const next = event.target.value;
              setTimeText(next);
              emit(dayKey, next);
            }}
            placeholder="10:45 AM"
            aria-invalid={timeError || !!error}
            className={cn(inputClassName, "uppercase")}
          />
        </ContentFormField>
      </div>
    </ContentFormField>
  );
};
