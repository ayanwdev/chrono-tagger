import { autoGoalLabel } from "@/lib/goal-utils";
import type {
  ItemLookupMap,
  ItemLookupStatuses,
} from "@/lib/hooks/use-item-lookups";
import type { Goal } from "@/lib/managers/goal";

export type GoalLookups = {
  tags: ItemLookupMap;
  books: ItemLookupMap;
  categories: ItemLookupMap;
  status: ItemLookupStatuses;
};

export function lookupName(
  map: ItemLookupMap,
  status: ItemLookupStatuses[keyof ItemLookupStatuses],
  id: string,
): string {
  const item = map.get(id);

  if (item) {
    return item.name;
  }

  return status === "error" ? "?" : "DELETED";
}

function namesFor(
  ids: string[],
  map: ItemLookupMap,
  status: ItemLookupStatuses[keyof ItemLookupStatuses],
): string[] {
  return ids.map((id) => lookupName(map, status, id));
}

export function goalItemNames(goal: Goal, lookups: GoalLookups): string[] {
  return [
    ...namesFor(goal.tagIds, lookups.tags, lookups.status.tags),
    ...namesFor(
      goal.categoryIds,
      lookups.categories,
      lookups.status.categories,
    ),
    ...namesFor(goal.bookIds, lookups.books, lookups.status.books),
  ];
}

export function goalLabel(goal: Goal, lookups: GoalLookups): string {
  return goal.name?.trim() || autoGoalLabel(goal, goalItemNames(goal, lookups));
}

export function goalFilterText(goal: Goal, lookups: GoalLookups): string {
  if (goal.period === "primary") {
    return "COUNTS ALL TRACKED TIME";
  }

  const parts: string[] = [];

  if (goal.tagIds.length > 0) {
    parts.push(
      `[tags: ${namesFor(goal.tagIds, lookups.tags, lookups.status.tags).join(", ")}]`,
    );
  }

  if (goal.categoryIds.length > 0) {
    parts.push(
      `[categories: ${namesFor(goal.categoryIds, lookups.categories, lookups.status.categories).join(", ")}]`,
    );
  }

  if (goal.bookIds.length > 0) {
    parts.push(
      `[books: ${namesFor(goal.bookIds, lookups.books, lookups.status.books).join(", ")}]`,
    );
  }

  return parts.join(" ");
}

export function goalSearchText(goal: Goal, lookups: GoalLookups): string {
  const period = goal.period === "primary" ? "primary daily" : goal.period;

  return [goalLabel(goal, lookups), period, ...goalItemNames(goal, lookups)]
    .join(" ")
    .toLocaleLowerCase();
}
