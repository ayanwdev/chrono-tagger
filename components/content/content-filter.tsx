"use client";

import { cn } from "cn";
import Down from "@/components/icons/down";
import Dropdown from "@/components/dropdown";
import type { KeybindId } from "@/lib/keybinds/registry";

export type ContentSelectOption = {
  value: string;
  label: string;
  keybind?: KeybindId;
};

export type ContentSelectProps = {
  label?: string;
  options: ContentSelectOption[];
  value: string;
  onChange: (value: string) => void;
};

export const ContentSelect = ({
  label,
  options,
  value,
  onChange,
}: ContentSelectProps) => {
  const selected =
    options.find((option) => option.value === value) ?? options[0];

  const trigger = (
    <span className="flex w-full min-w-0 items-center justify-between gap-2">
      <span className="inline-flex min-w-0 items-center gap-2">
        {label ? (
          <span className="shrink-0 text-foreground/60">{label}</span>
        ) : null}
        <span className="min-w-0 truncate" title={selected?.label}>
          {selected?.label}
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center">
        <Down />
      </span>
    </span>
  );

  return (
    <Dropdown
      variant="content"
      anchor="bottom end"
      name={trigger}
      className={cn(
        "flex h-11 w-full cursor-pointer items-center justify-between gap-2 border border-foreground/20 px-2 py-1 whitespace-nowrap uppercase hover:border-foreground/50 md:h-9 md:w-auto",
      )}
      buttons={options.map((option) => ({
        text: option.label,
        selected: option.value === value,
        keybind: option.keybind,
        onClick: () => onChange(option.value),
      }))}
    />
  );
};

export type ContentFilterProps = ContentSelectProps;

export const ContentFilter = (props: ContentFilterProps) => (
  <ContentSelect {...props} />
);
