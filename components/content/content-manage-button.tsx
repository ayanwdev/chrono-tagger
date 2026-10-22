"use client";

import { cn } from "cn";
import { useRef } from "react";
import Dropdown from "@/components/dropdown";
import Down from "@/components/icons/down";

export type ContentManageItem = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
};

export type ContentManageButtonProps = {
  items: ContentManageItem[];
  disabled?: boolean;
  ariaLabel?: string;
};

export const ContentManageButton = ({
  items,
  disabled,
  ariaLabel,
}: ContentManageButtonProps) => {
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <Dropdown
      variant="content"
      anchor="bottom end"
      triggerRef={triggerRef}
      triggerLabel={ariaLabel ?? "Manage"}
      disabled={disabled}
      name={
        <>
          manage <Down />
        </>
      }
      className={cn(
        "flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1 border border-foreground/20 px-2 py-1 whitespace-nowrap uppercase hover:border-foreground/50 md:min-h-0 md:w-24",
      )}
      buttons={items.map((item) => ({
        text: item.label,
        disabled: item.disabled,
        onClick: () => {
          triggerRef.current?.focus();
          item.onSelect();
        },
      }))}
    />
  );
};
