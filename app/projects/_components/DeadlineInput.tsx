"use client";

import { cn } from "cn";
import Down from "@/components/icons/down";
import { formatDeadlineDate } from "@/lib/format";
import { FieldError, inputClassName } from "../../tags/_components/ui";

type DeadlineInputProps = {
  id: string;
  value: string;
  min?: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  colorScheme: "light" | "dark";
};

const DeadlineInput = ({
  id,
  value,
  min,
  onChange,
  error,
  disabled,
  colorScheme,
}: DeadlineInputProps) => {
  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          "relative",
          "focus-within:outline focus-within:outline-1 focus-within:outline-offset-2 focus-within:outline-foreground",
        )}
      >
        <input
          type="text"
          value={value ? formatDeadlineDate(value) : ""}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          disabled={disabled}
          className={cn(inputClassName, "pointer-events-none pr-8")}
        />
        <Down className="pointer-events-none absolute top-1/2 right-2 h-3 w-3 -translate-y-1/2" />
        <input
          id={id}
          type="date"
          value={value}
          min={min}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onClick={(event) => {
            try {
              event.currentTarget.showPicker?.();
            } catch {
              // The browser may require a different user gesture.
            }
          }}
          aria-label="Deadline"
          aria-invalid={!!error}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          style={{ colorScheme }}
        />
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
};

export default DeadlineInput;
