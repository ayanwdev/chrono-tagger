"use client";

import { Input } from "@headlessui/react";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";
import { inputClassName } from "@/app/tags/_components/ui";
import { ContentFormField } from "./content-form-field";

type ContentFormInputProps = {
  label?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  name?: string;
  id?: string;
  showCharLimit?: boolean;
  error?: string;
  hint?: ReactNode;
  inputMode?: ComponentProps<"input">["inputMode"];
  suffix?: ReactNode;
};

export const ContentFormInput = ({
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  required,
  autoFocus,
  disabled,
  name,
  id,
  showCharLimit = true,
  error,
  hint,
  inputMode,
  suffix,
}: ContentFormInputProps) => {
  const input = (
    <Input
      id={id}
      name={name}
      type="text"
      value={value}
      maxLength={maxLength}
      required={required}
      autoFocus={autoFocus}
      disabled={disabled}
      {...(inputMode ? { inputMode } : {})}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-invalid={!!error}
      className={cn(inputClassName, suffix ? "min-w-0 flex-1" : undefined)}
    />
  );

  return (
    <ContentFormField
      label={label}
      htmlFor={id}
      error={error}
      hint={hint}
      charLimit={
        showCharLimit && label
          ? { value: value.length, max: maxLength }
          : undefined
      }
    >
      {suffix ? (
        <div className="flex items-stretch gap-1">
          {input}
          <span className="flex items-center border border-foreground/20 px-2 text-xs text-foreground/60">
            {suffix}
          </span>
        </div>
      ) : (
        input
      )}
    </ContentFormField>
  );
};
