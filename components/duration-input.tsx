"use client";

import { Field, Input } from "@headlessui/react";
import type { ReactNode } from "react";
import { formatDuration, parseDuration } from "@/lib/format";
import { FieldError, inputClassName } from "@/app/tags/_components/ui";

type DurationInputProps = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  error?: ReactNode;
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  hideFeedback?: boolean;
};

const DURATION_ERROR = "Enter a duration like 2h30m, 90m, 1.5h or 2:30.";

export const DurationInput = ({
  id,
  value,
  onChange,
  error,
  disabled,
  ariaLabel = "Estimate",
  placeholder = "2H30M / 90M / 1.5H / 2:30",
  hideFeedback,
}: DurationInputProps) => {
  const hasValue = value.trim().length > 0;
  const parsed = hasValue ? parseDuration(value) : null;
  const invalid = hasValue && parsed === null;

  return (
    <Field className="flex flex-col gap-1">
      <Input
        id={id}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || !!error}
        className={inputClassName}
      />
      {hideFeedback ? null : (
        <>
          <p className="text-xs text-foreground/50 uppercase">
            {!hasValue
              ? "no estimate"
              : parsed !== null
                ? `= ${formatDuration(parsed)}`
                : "invalid duration"}
          </p>
          <FieldError>{invalid ? DURATION_ERROR : error}</FieldError>
        </>
      )}
    </Field>
  );
};
