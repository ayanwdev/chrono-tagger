"use client";

import { cn } from "cn";
import { COLOR_PRESETS, isHexColor } from "./utils";
import {
  FieldError,
  focusRing,
  inputClassName,
  labelClassName,
  quietButtonClassName,
} from "./ui";

type ColorPickerProps = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  error?: string;
};

const ColorPicker = ({
  value,
  onChange,
  required = false,
  error,
}: ColorPickerProps) => {
  const valid = isHexColor(value);
  const selected = value.trim().toUpperCase();

  return (
    <div className="flex flex-col gap-2">
      <div
        className="flex flex-wrap gap-1"
        role="group"
        aria-label="Preset colors"
      >
        {COLOR_PRESETS.map((color) => {
          const active = selected === color;

          return (
            <button
              key={color}
              type="button"
              aria-label={`Use color ${color}`}
              aria-pressed={active}
              onClick={() => onChange(color)}
              className={cn(
                "h-7 w-7 cursor-pointer border border-foreground/40",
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
          <span
            aria-hidden="true"
            className={cn(
              "h-7 w-7 shrink-0 border border-foreground/40",
              valid ? "" : "bg-foreground/10",
            )}
            style={valid ? { backgroundColor: value.trim() } : undefined}
          />
          <input
            type="text"
            value={value}
            maxLength={7}
            spellCheck={false}
            onChange={(event) => onChange(event.target.value)}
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
          <button
            type="button"
            onClick={() => onChange("")}
            className={quietButtonClassName}
            aria-label="Clear color"
          >
            clear
          </button>
        )}
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
};

export default ColorPicker;
