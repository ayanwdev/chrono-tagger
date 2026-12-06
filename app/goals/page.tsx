"use client";

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ContentHeader } from "@/components/content/content-header";
import { useGoals } from "@/components/daily-goal/goal-progress-provider";
import { useKeybind } from "@/components/keybinds/use-keybind";
import { useDebouncedValue } from "@/components/use-debounced-value";
import type { GoalPeriod } from "@/lib/goal-utils";
import { useItemLookups } from "@/lib/hooks/use-item-lookups";
import type { GoalWithProgress } from "@/lib/hooks/use-goal-progress";
import { createGoalManager, type Goal } from "@/lib/managers/goal";
import ConfirmDialog from "@/app/tags/_components/ConfirmDialog";
import { LoadingText } from "@/components/ui";
import GoalForm from "./_components/GoalForm";
import { GoalList } from "./_components/GoalList";
import { StreakPanel } from "./_components/streak-panel";
import {
  goalLabel,
  goalSearchText,
  type GoalLookups,
} from "./_components/utils";

type PeriodFilter = "all" | GoalPeriod;
type SortBy = "period" | "progress" | "name";

const PERIOD_ORDER: Record<GoalPeriod, number> = {
  primary: 0,
  daily: 1,
  weekly: 2,
  monthly: 3,
};

const periodOptions: { value: PeriodFilter; label: string }[] = [
  { value: "all", label: "ALL" },
  { value: "primary", label: "PRIMARY" },
  { value: "daily", label: "DAILY" },
  { value: "weekly", label: "WEEKLY" },
  { value: "monthly", label: "MONTHLY" },
];

const sortOptions: { value: SortBy; label: string }[] = [
  { value: "period", label: "PERIOD" },
  { value: "progress", label: "PROGRESS" },
  { value: "name", label: "NAME" },
];

const pageClassName =
  "mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pt-16 pb-24 md:px-6";

function compareByPeriod(a: GoalWithProgress, b: GoalWithProgress): number {
  const periodDiff = PERIOD_ORDER[a.goal.period] - PERIOD_ORDER[b.goal.period];

  if (periodDiff !== 0) {
    return periodDiff;
  }

  const createdDiff = a.goal.createdAt.getTime() - b.goal.createdAt.getTime();

  if (createdDiff !== 0) {
    return createdDiff;
  }

  return a.goal.id.localeCompare(b.goal.id);
}

export default function Goals() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { status, goals, primary, error, retry } = useGoals();

  const manager = useMemo(() => (uid ? createGoalManager(uid) : null), [uid]);

  const itemLookups = useItemLookups({
    tags: true,
    books: true,
    categories: true,
  });
  const { tags, books, categories, status: lookupStatus } = itemLookups;

  const lookups: GoalLookups = useMemo(
    () => ({
      tags,
      books,
      categories,
      status: lookupStatus,
    }),
    [tags, books, categories, lookupStatus],
  );

  const [searchInput, setSearchInput] = useState("");
  const query = useDebouncedValue(searchInput);
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("all");
  const [sortBy, setSortBy] = useState<SortBy>("period");

  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const dialogOpen = formOpen || deletingGoal !== null;

  const allGoals = useMemo<GoalWithProgress[]>(
    () => (primary ? [primary, ...goals] : goals),
    [primary, goals],
  );

  const visibleGoals = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const filtered = allGoals.filter((item) => {
      if (periodFilter !== "all" && item.goal.period !== periodFilter) {
        return false;
      }

      return !term || goalSearchText(item.goal, lookups).includes(term);
    });

    return filtered.sort((a, b) => {
      if (sortBy === "progress") {
        const percentDiff = b.progress.percent - a.progress.percent;

        if (percentDiff !== 0) {
          return percentDiff;
        }

        return compareByPeriod(a, b);
      }

      if (sortBy === "name") {
        return goalLabel(a.goal, lookups).localeCompare(
          goalLabel(b.goal, lookups),
        );
      }

      return compareByPeriod(a, b);
    });
  }, [allGoals, query, periodFilter, sortBy, lookups]);

  const openNewGoal = useCallback(() => {
    setEditingGoal(null);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  const openEditGoal = useCallback((goal: Goal) => {
    setEditingGoal(goal);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  const handleSaved = useCallback(() => {
    setAnnouncement(editingGoal ? "Goal updated." : "Goal created.");
    setFormOpen(false);
    setEditingGoal(null);
  }, [editingGoal]);

  const handleDelete = useCallback(async () => {
    if (!manager || !deletingGoal) {
      return;
    }

    await manager.deleteGoal(deletingGoal.id);
    setAnnouncement("Goal deleted.");
  }, [manager, deletingGoal]);

  useKeybind("content.new", openNewGoal, { enabled: !dialogOpen });

  if (!uid) {
    return (
      <main className={pageClassName}>
        <LoadingText />
      </main>
    );
  }

  const state =
    status === "loading"
      ? "loading"
      : status === "error"
        ? "error"
        : visibleGoals.length === 0
          ? query.trim() || periodFilter !== "all"
            ? "no-matches"
            : "empty"
          : "ready";
  const noMatchQuery =
    query.trim() ||
    (periodFilter !== "all" ? `PERIOD ${periodFilter.toUpperCase()}` : "");

  return (
    <main className={pageClassName}>
      <StreakPanel />

      <div className="flex flex-col">
        <ContentHeader
          onNew={openNewGoal}
          count={{
            shown: visibleGoals.length,
            total: allGoals.length,
            singular: "GOAL",
            plural: "GOALS",
          }}
          search={{
            value: searchInput,
            onChange: setSearchInput,
            enabled: !dialogOpen,
          }}
          filter={{
            label: "PERIOD",
            options: periodOptions,
            value: periodFilter,
            onChange: (value) => setPeriodFilter(value as PeriodFilter),
          }}
          sort={{
            options: sortOptions,
            value: sortBy,
            onChange: (value) => setSortBy(value as SortBy),
          }}
        />

        <GoalList
          state={state}
          error={error?.message ?? null}
          query={noMatchQuery}
          onRetry={retry}
          onClearSearch={() => {
            setSearchInput("");
            setPeriodFilter("all");
          }}
          emptyMessage="NO GOALS YET. PRESS N TO CREATE ONE."
          goals={visibleGoals}
          lookups={lookups}
          onEdit={openEditGoal}
          onDelete={setDeletingGoal}
        />
      </div>

      {manager ? (
        <>
          <GoalForm
            key={`goal-form-${formSession}`}
            open={formOpen}
            goal={editingGoal}
            primaryExists={primary !== null}
            manager={manager}
            lookups={lookups}
            onClose={() => {
              setFormOpen(false);
              setEditingGoal(null);
            }}
            onSaved={handleSaved}
          />
          <ConfirmDialog
            open={deletingGoal !== null}
            title="Delete goal"
            description={
              deletingGoal
                ? deletingGoal.period === "primary"
                  ? "The daily goal will be removed and the footer will show no goal."
                  : "This goal will be removed. Sessions are not affected."
                : ""
            }
            confirmLabel="delete"
            onConfirm={handleDelete}
            onClose={() => setDeletingGoal(null)}
          />
        </>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </main>
  );
}
