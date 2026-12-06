"use client";

import { Button, Checkbox, Field, Input, Label } from "@headlessui/react";
import { cn } from "cn";
import { useMemo, useState, type SubmitEvent } from "react";
import ConfirmDialog from "@/app/tags/_components/ConfirmDialog";
import { ContentForm } from "@/components/content/content-form/content-form";
import { ContentFormField } from "@/components/content/content-form/content-form-field";
import { DurationInput } from "@/components/duration-input";
import Check from "@/components/icons/check";
import { useStreakContext } from "@/components/streak-provider";
import {
  FieldError,
  focusRing,
  inputClassName,
  quietButtonClassName,
} from "@/components/ui";
import { parseDuration } from "@/lib/format";
import type { WeekStart } from "@/lib/goal-utils";
import { StreakError, type StreakErrorField } from "@/lib/managers/streak";
import { STREAK_LIMITS } from "@/lib/streak-utils";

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

type FieldErrors = Partial<Record<StreakErrorField, string>>;

/** A value `parseDuration` round-trips exactly, seconds included. */
function durationInputValue(sec: number): string {
  if (sec % 3_600 === 0) {
    return `${sec / 3_600}h`;
  }

  if (sec % 60 === 0) {
    const hours = Math.floor(sec / 3_600);
    const minutes = (sec % 3_600) / 60;

    return hours > 0 ? `${hours}h${minutes}m` : `${minutes}m`;
  }

  if (sec < 3_600) {
    const minutes = Math.floor(sec / 60);

    return `${minutes}:${String(sec % 60).padStart(2, "0")}`;
  }

  return `${(sec / 3_600).toFixed(6)}h`;
}

type StreakSettingsDialogProps = {
  open: boolean;
  onClose: () => void;
};

export function StreakSettingsDialog({
  open,
  onClose,
}: StreakSettingsDialogProps) {
  return open ? <StreakSettingsDialogBody onClose={onClose} /> : null;
}

function StreakSettingsDialogBody({ onClose }: { onClose: () => void }) {
  const streak = useStreakContext();
  const initial = streak.settings;

  const [targetDays, setTargetDays] = useState(String(initial.targetDays));
  const [minimum, setMinimum] = useState(durationInputValue(initial.minSec));
  const [restDays, setRestDays] = useState<WeekStart[]>(initial.restWeekdays);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState<"reset" | "repair" | null>(null);
  const [repairResult, setRepairResult] = useState<string | null>(null);

  const parsedTarget = Number(targetDays);
  const parsedMin = minimum.trim() ? parseDuration(minimum) : null;
  const orderedWeekdays = useMemo(() => {
    const index = WEEKDAYS.indexOf(streak.weekStart ?? "mon");

    return [...WEEKDAYS.slice(index), ...WEEKDAYS.slice(0, index)];
  }, [streak.weekStart]);

  const sameRestDays = useMemo(() => {
    if (restDays.length !== initial.restWeekdays.length) {
      return false;
    }

    const set = new Set(initial.restWeekdays);

    return restDays.every((day) => set.has(day));
  }, [restDays, initial.restWeekdays]);

  const dirty =
    parsedTarget !== initial.targetDays ||
    parsedMin !== initial.minSec ||
    !sameRestDays;

  const clearError = (field: StreakErrorField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const submit = async () => {
    if (pending) {
      return;
    }

    const nextErrors: FieldErrors = {};
    const [minTarget, maxTarget] = STREAK_LIMITS.targetDays;
    const [minMinSec, maxMinSec] = STREAK_LIMITS.minSec;

    if (
      !Number.isInteger(parsedTarget) ||
      parsedTarget < minTarget ||
      parsedTarget > maxTarget
    ) {
      nextErrors.targetDays = `Streak goal must be between ${minTarget} and ${maxTarget} days.`;
    }

    if (parsedMin === null) {
      nextErrors.minSec = "Enter a duration like 1h, 30m or 1:30.";
    } else if (parsedMin < minMinSec || parsedMin > maxMinSec) {
      nextErrors.minSec = "Minimum must be between 1 minute and 24 hours.";
    }

    if (restDays.length > STREAK_LIMITS.maxRestDays) {
      nextErrors.restWeekdays = `Pick at most ${STREAK_LIMITS.maxRestDays} rest days.`;
    }

    setFieldErrors(nextErrors);
    setBanner(null);

    if (Object.keys(nextErrors).length > 0 || parsedMin === null) {
      return;
    }

    setPending(true);

    try {
      await streak.updateSettings({
        targetDays: parsedTarget,
        minSec: parsedMin,
        restWeekdays: restDays,
      });
      onClose();
    } catch (err) {
      if (err instanceof StreakError && err.field) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(
          err instanceof StreakError
            ? err.message
            : "Could not save your streak settings.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const toggleRestDay = (day: WeekStart) => {
    setRestDays((current) => {
      if (current.includes(day)) {
        return current.filter((item) => item !== day);
      }

      if (current.length >= STREAK_LIMITS.maxRestDays) {
        return current;
      }

      return [...current, day];
    });
    clearError("restWeekdays");
  };

  return (
    <>
      <ContentForm
        open
        onClose={onClose}
        onSubmit={handleSubmit}
        onRetry={() => void submit()}
        title="STREAK SETTINGS"
        busy={pending}
        submitDisabled={!dirty}
        error={
          banner ??
          (streak.status === "error"
            ? "Could not load your streak settings."
            : null)
        }
      >
        <ContentFormField
          label="STREAK GOAL (DAYS)"
          htmlFor="streak-target-days"
          error={fieldErrors.targetDays}
        >
          <Input
            id="streak-target-days"
            type="number"
            min={STREAK_LIMITS.targetDays[0]}
            max={STREAK_LIMITS.targetDays[1]}
            step={1}
            value={targetDays}
            disabled={pending}
            onChange={(event) => {
              setTargetDays(event.target.value);
              clearError("targetDays");
            }}
            className={inputClassName}
          />
        </ContentFormField>

        <ContentFormField
          label="MINIMUM TIME PER DAY"
          htmlFor="streak-minimum"
          error={fieldErrors.minSec}
          hint="A DAY COUNTS WHEN YOU LOG AT LEAST THIS MUCH COUNTED TIME. SESSIONS UNDER 1M DON'T COUNT. SEPARATE FROM YOUR DAILY GOAL."
        >
          <DurationInput
            id="streak-minimum"
            value={minimum}
            onChange={(value) => {
              setMinimum(value);
              clearError("minSec");
            }}
            disabled={pending}
            ariaLabel="Minimum time per day"
            placeholder="1H / 30M / 1:30"
          />
        </ContentFormField>

        <ContentFormField
          label="REST DAYS"
          error={fieldErrors.restWeekdays}
          hint="A MISSED REST DAY NEVER BREAKS THE STREAK. APPLIES TO PAST DAYS TOO. A NEW MINIMUM APPLIES ONLY TO DAYS FROM NOW ON."
        >
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
            {orderedWeekdays.map((day) => {
              const checked = restDays.includes(day);
              const disabled =
                pending ||
                (!checked && restDays.length >= STREAK_LIMITS.maxRestDays);

              return (
                <Field
                  key={day}
                  className={cn(
                    "flex items-center gap-2 p-2",
                    disabled ? "opacity-50" : "cursor-pointer",
                  )}
                >
                  <Checkbox
                    checked={checked}
                    disabled={disabled}
                    onChange={() => toggleRestDay(day)}
                    aria-label={WEEKDAY_LABELS[day]}
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center border border-foreground/50 bg-transparent data-checked:border-foreground data-checked:bg-foreground",
                      focusRing,
                    )}
                  >
                    {({ checked: isChecked }) => (
                      <Check
                        className={cn(
                          "h-3 w-3 text-background",
                          isChecked ? "visible" : "invisible",
                        )}
                      />
                    )}
                  </Checkbox>
                  <Label className="text-xs uppercase">
                    {WEEKDAY_LABELS[day]}
                  </Label>
                </Field>
              );
            })}
          </div>
        </ContentFormField>

        <div className="flex flex-col gap-2 border-t border-foreground/20 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs uppercase">
            <span className="text-foreground/60">BEST RECORD</span>
            <span>{streak.best}d</span>
          </div>

          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              onClick={() => setConfirming("reset")}
              disabled={pending || streak.best === 0}
              className={cn(
                quietButtonClassName,
                "border border-foreground/20 text-xs",
              )}
            >
              RESET RECORD
            </Button>
            <Button
              type="button"
              onClick={() => setConfirming("repair")}
              disabled={pending}
              className={cn(
                quietButtonClassName,
                "border border-foreground/20 text-xs",
              )}
            >
              REPAIR DAY TOTALS
            </Button>
          </div>

          {repairResult ? (
            <p className="text-xs text-foreground/60 uppercase">
              {repairResult}
            </p>
          ) : null}
          {fieldErrors.restWeekdays ? (
            <FieldError>{fieldErrors.restWeekdays}</FieldError>
          ) : null}
        </div>
      </ContentForm>

      <ConfirmDialog
        open={confirming === "reset"}
        title="Reset best record"
        description="The best streak record goes back to 0. It is recorded again from your current streak, and it keeps rising as the streak grows."
        confirmLabel="reset"
        onConfirm={async () => {
          await streak.resetBest();
        }}
        onClose={() => setConfirming(null)}
      />
      <ConfirmDialog
        open={confirming === "repair"}
        title="Repair day totals"
        description="Recalculates the daily totals from your counted sessions. Existing totals are overwritten with the correct values."
        confirmLabel="repair"
        onConfirm={async () => {
          const result = await streak.rebuildDays({ fillMissingDay: true });

          setRepairResult(`CHECKED ${result.checked}, FIXED ${result.fixed}`);
        }}
        onClose={() => setConfirming(null)}
      />
    </>
  );
}
