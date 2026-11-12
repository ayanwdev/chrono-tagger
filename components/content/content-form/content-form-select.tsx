"use client";

import { cn } from "cn";
import type { ReactNode } from "react";
import { focusRing } from "@/app/tags/_components/ui";
import Dropdown from "@/components/dropdown";
import Down from "@/components/icons/down";
import { ContentFormField } from "./content-form-field";

export type ContentFormSelectOption = {
  value: string;
  label: string;
};

type ContentFormSelectProps = {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  options: ContentFormSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  error?: string;
};

export const ContentFormSelect = ({
  label,
  value,
  onChange,
  options,
  placeholder = "NONE",
  disabled,
  error,
}: ContentFormSelectProps) => {
  const selected = options.find((option) => option.value === value);
  const selectedLabel = selected?.label ?? placeholder;

  return (
    <ContentFormField label={label} error={error}>
      <Dropdown
        variant="content"
        anchor="bottom start"
        triggerLabel={typeof label === "string" ? label : undefined}
        disabled={disabled}
        className={cn(
          "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border border-foreground/20 bg-transparent px-2 py-1 text-left text-base uppercase hover:border-foreground/50 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0",
          focusRing,
        )}
        name={
          <span className="flex w-full min-w-0 items-center justify-between gap-2">
            <span className="min-w-0 truncate" title={selectedLabel}>
              {selectedLabel}
            </span>
            <Down />
          </span>
        }
        buttons={options.map((option) => ({
          text: option.label,
          selected: option.value === value,
          onClick: () => onChange(option.value),
        }))}
      />
    </ContentFormField>
  );
};
