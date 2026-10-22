import { cn } from "cn";

export type ContentCountProps = {
  shown: number;
  total: number;
  singular: string;
  plural: string;
};

export const ContentCount = ({
  shown,
  total,
  singular,
  plural,
}: ContentCountProps) => {
  const noun = total === 1 ? singular : plural;
  const label =
    shown === total ? `${total} ${noun}` : `${shown} OF ${total} ${noun}`;

  return (
    <span
      className={cn(
        "text-xs whitespace-nowrap text-foreground/60 uppercase",
        shown !== total && "text-foreground/80",
      )}
    >
      {label}
    </span>
  );
};
