"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import type { ReactNode } from "react";
import { focusRing } from "@/components/ui";
import {
  ContentManageButton,
  type ContentManageButtonProps,
} from "@/components/content/content-manage-button";

const SWATCH_CLASS = "h-4 w-4 shrink-0 border border-foreground/40";
const TRAILING_WIDTH = "md:w-[14ch]";

export type ContentRowProps = {
  color?: string;
  hideColor?: boolean;
  title: string;
  subtitle?: ReactNode;
  details?: ReactNode;
  trailing?: ReactNode;
  muted?: boolean;
  onOpen?: () => void;
  manage: ContentManageButtonProps;
};

const renderText = (content: ReactNode) =>
  typeof content === "string" ? (
    <span className="block truncate">{content}</span>
  ) : (
    content
  );

export const ContentRow = ({
  color,
  hideColor = false,
  title,
  subtitle,
  details,
  trailing,
  muted,
  onOpen,
  manage,
}: ContentRowProps) => {
  return (
    <li className={cn("px-2 py-2 md:py-1.5", muted && "text-foreground/60")}>
      <div className="flex items-start gap-2 md:items-center md:gap-3">
        <Button
          type="button"
          onClick={onOpen}
          className={cn(
            "flex min-h-11 min-w-0 flex-1 cursor-pointer items-start gap-2 text-left uppercase md:min-h-0 md:items-center md:gap-3",
            "hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background",
            focusRing,
          )}
        >
          {hideColor ? null : (
            <span
              aria-hidden="true"
              className={cn("mt-0.5 md:mt-0", SWATCH_CLASS)}
              style={color ? { backgroundColor: color } : undefined}
            />
          )}
          <span className="flex min-w-0 flex-1 flex-col gap-1 md:gap-0.5">
            <span className="min-w-0 truncate" title={title}>
              {title}
            </span>

            {subtitle ? (
              <span className="hidden min-w-0 text-xs text-foreground/60 md:block">
                {renderText(subtitle)}
              </span>
            ) : null}

            {subtitle || trailing ? (
              <span className="flex min-w-0 items-center gap-2 text-xs md:hidden">
                <span className="min-w-0 flex-1 truncate text-foreground/60">
                  {renderText(subtitle)}
                </span>
                <span className="shrink-0 text-right whitespace-nowrap text-foreground/60">
                  {trailing}
                </span>
              </span>
            ) : null}

            {details ? <div className="w-full pt-1">{details}</div> : null}
          </span>

          <span
            className={cn(
              "hidden shrink-0 justify-end text-right text-xs whitespace-nowrap text-foreground/60 md:flex",
              TRAILING_WIDTH,
            )}
          >
            {trailing}
          </span>
        </Button>

        <ContentManageButton {...manage} />
      </div>
    </li>
  );
};
