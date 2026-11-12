"use client";

import type { ReactNode } from "react";
import { DurationInput } from "@/components/duration-input";
import { formatDuration, parseDuration } from "@/lib/format";
import { ContentFormField } from "./content-form-field";

type ContentFormDurationProps = {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  hintPrefix?: string;
  labelRight?: ReactNode;
  id?: string;
  ariaLabel?: string;
};

export const ContentFormDuration = ({
  label,
  value,
  onChange,
  error,
  disabled,
  hintPrefix,
  labelRight,
  id,
  ariaLabel,
}: ContentFormDurationProps) => {
  const hasValue = value.trim().length > 0;
  const parsed = hasValue ? parseDuration(value) : null;
  const hint = !hasValue
    ? "NO ESTIMATE"
    : parsed !== null
      ? `= ${formatDuration(parsed)}`
      : "INVALID DURATION";

  return (
    <ContentFormField
      label={label}
      htmlFor={id}
      error={error}
      labelRight={labelRight}
      hint={hintPrefix ? `${hintPrefix} ${hint}` : hint}
    >
      <DurationInput
        id={id}
        value={value}
        onChange={onChange}
        disabled={disabled}
        ariaLabel={
          ariaLabel ?? (typeof label === "string" ? label : "Duration")
        }
        hideFeedback
      />
    </ContentFormField>
  );
};
