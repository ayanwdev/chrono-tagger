"use client";

import { Button, Input } from "@headlessui/react";
import { cn } from "cn";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import {
  focusRing,
  inputClassName,
  labelClassName,
  quietButtonClassName,
} from "@/app/tags/_components/ui";
import { COLOR_PRESETS } from "@/app/tags/_components/utils";
import { Plus } from "@/components/icons/plus";
import { normalizeColor } from "@/lib/colors";
import { ContentFormField } from "./content-form-field";

type ContentFormColorPickerProps = {
  label: ReactNode;
  value?: string;
  onChange: (value: string | undefined) => void;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
};

const stopRowActivation = (
  event: MouseEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>,
) => {
  event.stopPropagation();
};

export const ContentFormColorPicker = ({
  label,
  value,
  onChange,
  error,
  required,
  disabled,
  id,
}: ContentFormColorPickerProps) => {
  const selected = normalizeColor(value);
  const displayValue = value ?? "";

  return (
    <ContentFormField label={label} htmlFor={id} error={error}>
      <div className="flex flex-col gap-2">
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Preset colors"
        >
          {COLOR_PRESETS.map((color) => {
            const active = selected === color;

            return (
              <Button
                key={color}
                type="button"
                disabled={disabled}
                aria-label={`Use color ${color}`}
                aria-pressed={active}
                onClick={(event) => {
                  stopRowActivation(event);
                  onChange(color);
                }}
                onKeyDown={stopRowActivation}
                className={cn(
                  "h-7 w-7 cursor-pointer border border-foreground/40 disabled:cursor-not-allowed disabled:opacity-50",
                  active &&
                    "outline outline-2 outline-offset-2 outline-foreground",
                  focusRing,
                )}
                style={{ backgroundColor: color }}
              />
            );
          })}
        </div>
        <div className="flex items-stretch gap-1">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {selected ? (
              <span
                aria-hidden="true"
                className="h-7 w-7 shrink-0 border border-foreground/40"
                style={{ backgroundColor: selected }}
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-foreground/40 text-foreground/60"
              >
                <Plus />
              </span>
            )}
            <Input
              id={id}
              type="text"
              value={displayValue}
              maxLength={7}
              spellCheck={false}
              disabled={disabled}
              onChange={(event) => {
                const raw = event.target.value;
                const normalized = normalizeColor(raw);

                if (normalized) {
                  onChange(normalized);
                } else if (!raw.trim()) {
                  onChange(undefined);
                } else {
                  onChange(raw);
                }
              }}
              onBlur={() => {
                const normalized = normalizeColor(value);

                if (normalized && normalized !== value) {
                  onChange(normalized);
                }
              }}
              placeholder="#RRGGBB"
              aria-label={
                required ? "Color hex value" : "Optional color hex value"
              }
              aria-invalid={!!error}
              className={cn(inputClassName, "min-w-0 flex-1")}
            />
          </div>
          {required ? (
            <span className={cn(labelClassName, "flex items-center px-2")}>
              required
            </span>
          ) : (
            <Button
              type="button"
              disabled={disabled}
              onClick={(event) => {
                stopRowActivation(event);
                onChange(undefined);
              }}
              onKeyDown={stopRowActivation}
              className={quietButtonClassName}
              aria-label="Clear color"
            >
              clear
            </Button>
          )}
        </div>
      </div>
    </ContentFormField>
  );
};
