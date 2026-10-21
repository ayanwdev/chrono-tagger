"use client";

import { cn } from "cn";
import type { KeyboardEvent } from "react";
import KbdShortcut from "@/components/shortcut";
import type { Category } from "@/lib/managers/category";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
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
  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLLIElement>,
    category: Category,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onEdit(category);
    }
  };

  return (
    <div className="-mx-3 flex flex-col gap-0 md:mx-0">
      {error ? (
        <div className="mb-2">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}
      <div className="flex flex-col gap-2 border border-foreground/20 p-2 md:flex-row md:items-center md:justify-between">
        <button
          type="button"
          onClick={onCreate}
          className={cn(
            primaryButtonClassName,
            "w-full justify-center md:w-auto",
          )}
        >
          new <KbdShortcut text="n" />
        </button>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && categories.length === 0 ? (
          <EmptyText>
            No categories yet.{" "}
            <span className="hidden md:inline">
              Press <KbdShortcut text="n" /> to create one.
            </span>
          </EmptyText>
        ) : null}
        {!loading && !error && categories.length > 0 ? (
          <ul className="divide-y divide-foreground/20">
            {categories.map((category) => {
              const count = tagCounts.get(category.id) ?? 0;

              return (
                <li
                  key={category.id}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    onEdit(category);
                  }}
                  onKeyDown={(event) => handleRowKeyDown(event, category)}
                  className={cn(
                    "flex cursor-pointer flex-col gap-2 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background md:flex-row md:flex-wrap md:items-center md:gap-3",
                    focusRing,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="hidden h-4 w-4 shrink-0 border border-foreground/40 md:block"
                    style={{ backgroundColor: category.color }}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1 md:gap-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 border border-foreground/40 md:hidden"
                        style={{ backgroundColor: category.color }}
                      />
                      <p
                        className="min-w-0 flex-1 truncate uppercase"
                        title={category.name}
                      >
                        {category.name}
                      </p>
                      <span className="hidden text-xs whitespace-nowrap text-foreground/60 uppercase md:inline">
                        {count} {count === 1 ? "tag" : "tags"}
                      </span>
                    </div>
                    <span className="text-xs whitespace-nowrap text-foreground/60 uppercase md:hidden">
                      {count} {count === 1 ? "tag" : "tags"}
                    </span>
                  </div>
                  <div className="flex w-full items-stretch gap-1 md:w-auto md:shrink-0 md:flex-wrap md:items-center">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onEdit(category);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Edit ${category.name}`}
                      className={cn(
                        quietButtonClassName,
                        "flex-1 justify-center whitespace-nowrap md:flex-none",
                      )}
                    >
                      edit
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onDelete(category);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Delete ${category.name}`}
                      className={cn(
                        quietButtonClassName,
                        "flex-1 justify-center whitespace-nowrap md:flex-none",
                      )}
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
