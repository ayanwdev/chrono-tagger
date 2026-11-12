"use client";

import { Field, Label, RadioGroup, Switch } from "@headlessui/react";
import { cn } from "cn";
import type { ReactNode } from "react";
import {
  FieldError,
  fieldClassName,
  focusRing,
  labelClassName,
} from "@/app/tags/_components/ui";
import { ContentFormLabel } from "./content-form-field";

type ContentFormSwitchProps = {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

export const ContentFormSwitch = ({
  label,
  checked,
  onChange,
  disabled,
}: ContentFormSwitchProps) => (
  <Field className="flex min-h-11 items-center justify-between gap-2 md:min-h-0">
    <Label className={labelClassName}>{label}</Label>
    <Switch
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      className={({ checked }) =>
        cn(
          "relative inline-flex h-6 w-12 shrink-0 cursor-pointer items-center border",
          checked
            ? "border-foreground bg-foreground"
            : "border-foreground/40 bg-transparent",
          disabled && "cursor-not-allowed opacity-50",
          focusRing,
        )
      }
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-4 w-4 transition-transform",
          checked
            ? "translate-x-7 bg-background"
            : "translate-x-1 bg-foreground",
        )}
      />
    </Switch>
  </Field>
);

export type ContentFormSegmentedOption<T extends string> = {
  value: T;
  label: string;
  disabled?: boolean;
};

type ContentFormSegmentedProps<T extends string> = {
  label?: ReactNode;
  value: T;
  onChange: (value: T) => void;
  options: ContentFormSegmentedOption<T>[];
  disabled?: boolean;
  error?: string;
};

export const ContentFormSegmented = <T extends string>({
  label,
  value,
  onChange,
  options,
  disabled,
  error,
}: ContentFormSegmentedProps<T>) => (
  <Field className={fieldClassName}>
    {label ? <ContentFormLabel>{label}</ContentFormLabel> : null}
    <RadioGroup
      value={value}
      onChange={onChange}
      disabled={disabled}
      className="grid grid-cols-4 gap-1"
    >
      {options.map((option) => (
        <RadioGroup.Option
          key={option.value}
          value={option.value}
          disabled={disabled || option.disabled}
          className={({ checked, disabled: optionDisabled }) =>
            cn(
              "flex min-h-11 min-w-0 cursor-pointer items-center justify-center border border-foreground/20 px-1 py-1 text-xs uppercase outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-foreground md:min-h-0",
              checked
                ? "bg-foreground text-background"
                : "hover:border-foreground/50",
              optionDisabled && !checked && "cursor-not-allowed opacity-40",
            )
          }
        >
          <span className="truncate">{option.label}</span>
        </RadioGroup.Option>
      ))}
    </RadioGroup>
    <FieldError>{error}</FieldError>
  </Field>
);
