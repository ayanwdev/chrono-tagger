"use client";

import { cn } from "cn";
import { useTheme } from "next-themes";
import type { ReactNode } from "react";
import { inputClassName } from "@/components/ui";
import Down from "@/components/icons/down";
import { formatDeadlineDate } from "@/lib/format";
import { ContentFormField } from "./content-form-field";

type ContentFormDatePickerProps = {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  min?: string;
  /** Latest selectable day key, `YYYY-MM-DD`. */
  max?: string;
  id?: string;
};

export const ContentFormDatePicker = ({
  label,
  value,
  onChange,
  error,
  disabled,
  min,
  max,
  id,
}: ContentFormDatePickerProps) => {
  const { resolvedTheme } = useTheme();
  const colorScheme = resolvedTheme === "light" ? "light" : "dark";

  return (
    <ContentFormField label={label} htmlFor={id} error={error}>
      <div className="relative focus-within:outline focus-within:outline-1 focus-within:outline-offset-2 focus-within:outline-foreground">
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
          max={max}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onClick={(event) => {
            try {
              event.currentTarget.showPicker?.();
            } catch {
              // The browser may require a different user gesture.
            }
          }}
          aria-label={typeof label === "string" ? label : "Date"}
          aria-invalid={!!error}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          style={{ colorScheme }}
        />
      </div>
    </ContentFormField>
  );
};
