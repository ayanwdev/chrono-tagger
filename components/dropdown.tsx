"use client";

import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps, CSSProperties, ReactNode, Ref } from "react";
import KbdShortcut from "./shortcut";

type DropdownLink = { href: string; text: string; color?: string };
type DropdownButton = {
  text: string;
  onClick: () => void;
  color?: string;
  disabled?: boolean;
  selected?: boolean;
  shortcut?: string;
};

type DropdownVariant = "default" | "content";
type DropdownAnchor = ComponentProps<typeof MenuItems>["anchor"];

const itemClassName = cn(
  "inline-flex w-full cursor-pointer items-center rounded-none p-1 px-2 transition-colors",
  "text-[var(--item-color)] hover:bg-[var(--item-color)] hover:text-[var(--background)]",
  "data-[focus]:bg-[var(--item-color)] data-[focus]:text-[var(--background)]",
);

const contentTriggerClassName =
  "inline-flex cursor-pointer items-center rounded-none outline-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-not-allowed disabled:opacity-50";

const itemStyle = (color?: string) =>
  ({ "--item-color": color ?? "var(--foreground)" }) as CSSProperties;

const activeClassName = "bg-[var(--item-color)] text-[var(--background)]";

const Check = () => (
  <svg
    aria-hidden
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="ml-auto h-3 w-3 shrink-0"
  >
    <path d="m5 13 4 4L19 7" />
  </svg>
);

const Dropdown = ({
  name,
  links,
  buttons,
  active,
  className,
  anchor = "bottom",
  variant = "default",
  disabled,
  triggerRef,
  triggerLabel,
}: {
  name: ReactNode;
  links?: DropdownLink[];
  buttons?: DropdownButton[];
  active?: boolean;
  className?: string;
  anchor?: DropdownAnchor;
  variant?: DropdownVariant;
  disabled?: boolean;
  triggerRef?: Ref<HTMLButtonElement>;
  triggerLabel?: string;
}) => {
  const pathname = usePathname();
  const isContent = variant === "content";

  return (
    <Menu>
      <MenuButton
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={triggerLabel}
        className={cn(
          isContent ? contentTriggerClassName : itemClassName,
          active && activeClassName,
          className,
        )}
        style={itemStyle()}
      >
        <span className="inline-flex min-w-0 flex-1 items-center gap-1">
          {typeof name === "string" ? name.toUpperCase() : name}
        </span>
      </MenuButton>
      <MenuItems
        anchor={anchor}
        modal={false}
        className={cn(
          "z-50 mt-1 flex max-h-60 min-w-40 flex-col overflow-y-auto rounded-none border border-foreground/20 bg-background p-1 text-foreground focus:outline-none",
          isContent ? "min-w-[var(--button-width)] shadow-none" : "shadow-md",
        )}
      >
        {links?.map((link) => {
          const active =
            pathname === link.href ||
            (link.href !== "/" && pathname.startsWith(`${link.href}/`));

          return (
            <MenuItem
              key={link.href}
              as={Link}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(itemClassName, active && activeClassName)}
              style={itemStyle(link.color)}
            >
              {link.text.toUpperCase()}
            </MenuItem>
          );
        })}
        {links?.length && buttons?.length ? (
          <div role="separator" className="my-1 h-px w-full bg-foreground/20" />
        ) : null}
        {buttons?.map((button) => (
          <MenuItem
            key={button.text}
            as="button"
            type="button"
            onClick={button.onClick}
            disabled={button.disabled}
            className={cn(
              itemClassName,
              button.disabled && "cursor-not-allowed opacity-40",
            )}
            style={itemStyle(button.color)}
          >
            {button.text.toUpperCase()}
            {button.shortcut ? <KbdShortcut text={button.shortcut} /> : null}
            {button.selected ? <Check /> : null}
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
};

export default Dropdown;
