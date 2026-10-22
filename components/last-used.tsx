import { formatRelativeTime } from "@/lib/format";

export const LastUsed = ({ date }: { date: Date | null }) => (
  <span
    className="whitespace-nowrap uppercase"
    title={date ? date.toLocaleString() : "Never used"}
  >
    {formatRelativeTime(date)}
  </span>
);
