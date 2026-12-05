"use client";

import { Button, Field, Input, Label } from "@headlessui/react";
import { cn } from "cn";
import { useRef } from "react";
import { useKeybind } from "@/components/keybinds/use-keybind";
import { inputClassName } from "@/components/ui";
import Shortcut from "@/components/shortcut";

export type ContentSearchProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  enabled?: boolean;
};

export const ContentSearch = ({
  value,
  onChange,
  placeholder = "search",
  enabled = true,
}: ContentSearchProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useKeybind("content.search", () => inputRef.current?.focus(), { enabled });

  return (
    <Field className="relative w-full min-w-0">
      <Label className="sr-only">Search</Label>
      <Input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            event.stopPropagation();
            onChange("");
          }
        }}
        placeholder={placeholder.toUpperCase()}
        className={cn(inputClassName, "h-11 px-2 py-0 pr-20 uppercase md:h-9")}
      />
      {value ? (
        <Button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          className={cn(
            "absolute top-1/2 right-1 inline-flex min-h-11 -translate-y-1/2 cursor-pointer items-center px-2 text-xs uppercase hover:bg-foreground hover:text-background",
            "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-foreground md:min-h-0",
          )}
        >
          clear
        </Button>
      ) : (
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2">
          <Shortcut id="content.search" />
        </span>
      )}
    </Field>
  );
};
