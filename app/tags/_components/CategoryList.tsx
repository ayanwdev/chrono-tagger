"use client";

import type { Category } from "@/lib/managers/category";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  primaryButtonClassName,
  quietButtonClassName,
} from "./ui";

type CategoryListProps = {
  categories: Category[];
  tagCounts: Map<string, number>;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
};

const CategoryList = ({
  categories,
  tagCounts,
  loading,
  error,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: CategoryListProps) => {
  return (
    <div className="flex flex-col gap-0">
      {error ? (
        <div className="mb-2">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-foreground/20 p-2">
        <button
          type="button"
          onClick={onCreate}
          className={primaryButtonClassName}
        >
          new <span className="ml-2 text-zinc-400">[n]</span>
        </button>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && categories.length === 0 ? (
          <EmptyText>No categories yet. Press [n] to create one.</EmptyText>
        ) : null}
        {!loading && !error && categories.length > 0 ? (
          <ul className="divide-y divide-foreground/20">
            {categories.map((category) => {
              const count = tagCounts.get(category.id) ?? 0;

              return (
                <li
                  key={category.id}
                  className="flex flex-wrap items-center gap-3 p-2"
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 border border-foreground/40"
                    style={{ backgroundColor: category.color }}
                  />
                  <p className="min-w-0 flex-1 truncate uppercase">
                    {category.name}
                  </p>
                  <span className="text-xs text-foreground/60 uppercase">
                    {count} {count === 1 ? "tag" : "tags"}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(category)}
                      aria-label={`Edit ${category.name}`}
                      className={quietButtonClassName}
                    >
                      edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(category)}
                      aria-label={`Delete ${category.name}`}
                      className={quietButtonClassName}
                    >
                      delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
};

export default CategoryList;
