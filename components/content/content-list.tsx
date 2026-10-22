"use client";

import { Button } from "@headlessui/react";
import { cn } from "cn";
import type { ReactNode } from "react";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
} from "@/app/tags/_components/ui";

type ContentListState = "loading" | "error" | "empty" | "no-matches" | "ready";

type ContentListProps = {
  state: ContentListState;
  error?: string | null;
  query?: string;
  onRetry?: () => void;
  onClearSearch?: () => void;
  emptyMessage: string;
  children: ReactNode;
};

export const ContentList = ({
  state,
  error,
  query,
  onRetry,
  onClearSearch,
  emptyMessage,
  children,
}: ContentListProps) => {
  return (
    <div className="border-x border-b border-foreground/20">
      {state === "loading" ? <LoadingText /> : null}
      {state === "error" ? (
        <div className="p-2">
          <ErrorBanner
            message={error ?? "Could not load content."}
            onRetry={onRetry}
          />
        </div>
      ) : null}
      {state === "empty" ? <EmptyText>{emptyMessage}</EmptyText> : null}
      {state === "no-matches" ? (
        <div className="flex flex-col items-start gap-2 p-4">
          <p className="text-sm text-foreground/60 uppercase">
            no matches for &quot;{query}&quot;.
          </p>
          {onClearSearch ? (
            <Button
              type="button"
              onClick={onClearSearch}
              className={cn(
                "min-h-11 cursor-pointer px-2 py-1 text-xs uppercase hover:bg-foreground hover:text-background md:min-h-0",
                focusRing,
              )}
            >
              clear search
            </Button>
          ) : null}
        </div>
      ) : null}
      {state === "ready" ? children : null}
    </div>
  );
};
