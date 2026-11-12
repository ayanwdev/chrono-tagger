"use client";

import { Field, Label } from "@headlessui/react";
import { cn } from "cn";
import type { ReactNode } from "react";
import {
  FieldError,
  fieldClassName,
  labelClassName,
} from "@/app/tags/_components/ui";

type ContentFormLabelProps = {
  children?: ReactNode;
  htmlFor?: string;
  charLimit?: { value: number; max: number };
  right?: ReactNode;
  className?: string;
};

export const ContentFormLabel = ({
  children,
  htmlFor,
  charLimit,
  right,
  className,
}: ContentFormLabelProps) => (
  <div
    className={cn("flex min-w-0 items-center justify-between gap-2", className)}
  >
    {children ? (
      <Label
        htmlFor={htmlFor}
        className={cn(labelClassName, "whitespace-nowrap")}
      >
        {children}
      </Label>
    ) : (
      <span />
    )}
    <span className="flex items-center gap-2 text-xs whitespace-nowrap text-foreground/60">
      {right}
      {charLimit ? (
        <span>
          {charLimit.value} / {charLimit.max}
        </span>
      ) : null}
    </span>
  </div>
);

export const ContentFormHint = ({ children }: { children: ReactNode }) => (
  <p className="text-xs text-foreground/50 uppercase">{children}</p>
);

type ContentFormFieldProps = {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  charLimit?: { value: number; max: number };
  labelRight?: ReactNode;
  children: ReactNode;
  className?: string;
};

export const ContentFormField = ({
  label,
  htmlFor,
  hint,
  error,
  charLimit,
  labelRight,
  children,
  className,
}: ContentFormFieldProps) => {
  const showLabel =
    label !== undefined || charLimit !== undefined || labelRight;

  return (
    <Field className={cn(fieldClassName, className)}>
      {showLabel ? (
        <ContentFormLabel
          htmlFor={htmlFor}
          charLimit={charLimit}
          right={labelRight}
          className={label === undefined ? "sr-only" : undefined}
        >
          {label}
        </ContentFormLabel>
      ) : null}
      {children}
      {hint ? <ContentFormHint>{hint}</ContentFormHint> : null}
      <FieldError>{error}</FieldError>
    </Field>
  );
};
