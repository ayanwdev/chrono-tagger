"use client";

import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";

type DropdownLink = { href: string; text: string; color?: string };
type DropdownButton = {
  text: string;
  onClick: () => void;
  color?: string;
};

const itemClassName = cn(
  "inline-flex w-full cursor-pointer items-center rounded-none p-1 px-2 transition-colors",
  "text-[var(--item-color)] hover:bg-[var(--item-color)] hover:text-[var(--background)]",
  "data-[focus]:bg-[var(--item-color)] data-[focus]:text-[var(--background)]",
);

const itemStyle = (color?: string) =>
  ({ "--item-color": color ?? "var(--foreground)" }) as CSSProperties;

const activeClassName = "bg-[var(--item-color)] text-[var(--background)]";

const Dropdown = ({
  name,
  links,
  buttons,
  active,
  className,
}: {
  name: ReactNode;
  links?: DropdownLink[];
  buttons?: DropdownButton[];
  active?: boolean;
  className?: string;
}) => {
  const pathname = usePathname();

  return (
    <Menu>
      <MenuButton
        type="button"
        className={cn(itemClassName, active && activeClassName, className)}
        style={itemStyle()}
      >
        <span className="inline-flex items-center gap-1">
          {typeof name === "string" ? name.toUpperCase() : name}
        </span>
      </MenuButton>
      <MenuItems
        anchor="bottom"
        className="z-50 mt-1 flex max-h-60 min-w-40 flex-col overflow-y-auto rounded-none border border-foreground/20 bg-background p-1 text-foreground shadow-md focus:outline-none"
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
            className={itemClassName}
            style={itemStyle(button.color)}
          >
            {button.text.toUpperCase()}
          </MenuItem>
        ))}
      </MenuItems>
    </Menu>
  );
};

export default Dropdown;
