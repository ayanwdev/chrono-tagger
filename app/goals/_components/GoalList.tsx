"use client";

import { ContentBadge } from "@/components/content/content-badge";
import { ContentList } from "@/components/content/content-list";
import { ContentRow } from "@/components/content/content-row";
import { ProgressBar } from "@/components/progress-bar";
import { formatDuration } from "@/lib/format";
import type { GoalProgress } from "@/lib/goal-utils";
import type { GoalWithProgress } from "@/lib/hooks/use-goal-progress";
import type { Goal } from "@/lib/managers/goal";
import { goalFilterText, goalLabel, type GoalLookups } from "./utils";

type GoalListState = "loading" | "error" | "empty" | "no-matches" | "ready";

type GoalListProps = {
  state: GoalListState;
  error: string | null;
  query: string;
  onRetry: () => void;
  onClearSearch: () => void;
  emptyMessage: string;
  goals: GoalWithProgress[];
  lookups: GoalLookups;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
};

function GoalProgressLine({ progress }: { progress: GoalProgress }) {
  const spent = formatDuration(progress.spentSec);
  const target = formatDuration(progress.targetSec);

  return (
    <div className="flex flex-col gap-1">
      <ProgressBar
        variant="outline"
        value={progress.spentSec}
        max={progress.targetSec}
        label="Goal progress"
        valueText={`${spent} of ${target}, ${progress.percent}%`}
      />
      <div className="flex items-center justify-between gap-2 text-xs text-foreground/60 uppercase">
        <span className="whitespace-nowrap">
          {spent} / {target}
        </span>
        <span className="whitespace-nowrap">{progress.percent}%</span>
      </div>
    </div>
  );
}

export const GoalList = ({
  state,
  error,
  query,
  onRetry,
  onClearSearch,
  emptyMessage,
  goals,
  lookups,
  onEdit,
  onDelete,
}: GoalListProps) => {
  return (
    <ContentList
      state={state}
      error={error}
      query={query}
      onRetry={onRetry}
      onClearSearch={onClearSearch}
      emptyMessage={emptyMessage}
    >
      <ul className="divide-y divide-foreground/20">
        {goals.map(({ goal, progress }) => {
          const title = goalLabel(goal, lookups);
          const filterText = goalFilterText(goal, lookups);
          const periodLabel =
            goal.period === "primary" ? "PRIMARY" : goal.period.toUpperCase();
          const trailing = progress.met
            ? "MET"
            : `${formatDuration(progress.remainingSec)} LEFT`;

          return (
            <ContentRow
              key={goal.id}
              title={title}
              subtitle={
                <span className="flex min-w-0 items-center gap-2">
                  <ContentBadge
                    variant={goal.period === "primary" ? "inverted" : "outline"}
                  >
                    {periodLabel}
                  </ContentBadge>
                  <span className="min-w-0 truncate" title={filterText}>
                    {filterText}
                  </span>
                </span>
              }
              details={<GoalProgressLine progress={progress} />}
              trailing={trailing}
              onOpen={() => onEdit(goal)}
              manage={{
                ariaLabel: `Manage ${title}`,
                items: [
                  { label: "Edit", onSelect: () => onEdit(goal) },
                  { label: "Delete", onSelect: () => onDelete(goal) },
                ],
              }}
            />
          );
        })}
      </ul>
    </ContentList>
  );
};
