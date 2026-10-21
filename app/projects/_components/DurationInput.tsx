"use client";

import { formatDuration, parseDuration } from "@/lib/format";
import { FieldError, inputClassName } from "../../tags/_components/ui";

type DurationInputProps = {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
};

const DURATION_ERROR = "Enter a duration like 2h30m, 90m, 1.5h or 2:30.";

const DurationInput = ({
  value,
  onChange,
  error,
  disabled,
}: DurationInputProps) => {
  const hasValue = value.trim().length > 0;
  const parsed = hasValue ? parseDuration(value) : null;
  const invalid = hasValue && parsed === null;

  return (
    <div className="flex flex-col gap-1">
      <input
        type="text"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        placeholder="2H30M / 90M / 1.5H / 2:30"
        aria-label="Estimate"
        aria-invalid={invalid || !!error}
        className={inputClassName}
      />
      <p className="text-xs text-foreground/50 uppercase">
        {!hasValue
          ? "no estimate"
          : parsed !== null
            ? `= ${formatDuration(parsed)}`
            : "invalid duration"}
      </p>
      <FieldError>{invalid ? DURATION_ERROR : error}</FieldError>
    </div>
  );
};

export default DurationInput;
