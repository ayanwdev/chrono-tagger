import { cn } from "cn";
import type { ReactNode } from "react";

type ContentBadgeProps = {
  children: ReactNode;
  variant?: "outline" | "inverted";
};

export const ContentBadge = ({
  children,
  variant = "outline",
}: ContentBadgeProps) => {
  return (
    <span
      className={cn(
        "inline-flex items-center px-1 whitespace-nowrap uppercase",
        variant === "inverted"
          ? "bg-foreground text-background"
          : "border border-foreground/40",
      )}
    >
      {children}
    </span>
  );
};
