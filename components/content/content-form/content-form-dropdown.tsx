"use client";

import type { ReactNode } from "react";
import { MultiSelect, type MultiSelectOption } from "@/components/dropdown";
import { ContentFormField } from "./content-form-field";

export type ContentFormDropdownOption = {
  value: string;
  label: string;
};

type ContentFormDropdownProps = {
  label: ReactNode;
  value: string[];
  onChange: (value: string[]) => void;
  options: ContentFormDropdownOption[];
  /** Maximum number of selected values. Unselected options disable at the cap. */
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  error?: string;
};

/**
 * Multi-select dropdown used inside content forms. Wraps `MultiSelect` from
 * `components/dropdown.tsx` and enforces the selection cap by disabling
 * unselected options.
 */
export const ContentFormDropdown = ({
  label,
  value,
  onChange,
  options,
  max,
  placeholder,
  disabled,
  error,
}: ContentFormDropdownProps) => {
  const atLimit = max !== undefined && value.length >= max;
  const selectOptions: MultiSelectOption[] = options.map((option) => ({
    ...option,
    disabled: !value.includes(option.value) && atLimit,
  }));

  return (
    <ContentFormField label={label} error={error}>
      <MultiSelect
        value={value}
        onChange={onChange}
        options={selectOptions}
        disabled={disabled}
        {...(placeholder ? { placeholder } : {})}
      />
    </ContentFormField>
  );
};
