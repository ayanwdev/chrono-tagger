import { cn } from "cn";

export type ProgressBarProps = {
  value: number;
  max: number;
  label: string;
  valueText?: string;
  size?: "sm" | "md";
  variant?: "solid" | "outline";
  loading?: boolean;
  className?: string;
};

const sizeClassName = {
  sm: "h-1.5",
  md: "h-2.5",
} as const;

export const ProgressBar = ({
  value,
  max,
  label,
  valueText,
  size = "sm",
  variant = "solid",
  loading = false,
  className,
}: ProgressBarProps) => {
  const hasMax = max > 0;
  const fillPercent = loading || !hasMax ? 0 : (value / max) * 100;
  const width = Math.min(100, Math.max(0, fillPercent));
  const now = Math.max(0, Math.min(value, max));

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={loading ? undefined : now}
      aria-valuetext={valueText}
      aria-busy={loading || undefined}
      className={cn(
        "w-full overflow-hidden",
        sizeClassName[size],
        variant === "solid"
          ? "bg-zinc-800"
          : "border border-foreground/30 bg-transparent",
        className,
      )}
    >
      <div
        className={cn(
          "h-full motion-safe:transition-[width]",
          variant === "solid" ? "bg-slate-100" : "bg-foreground",
        )}
        style={{ width: `${width}%` }}
      />
    </div>
  );
};
