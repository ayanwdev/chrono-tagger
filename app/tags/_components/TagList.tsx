"use client";

import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { cn } from "cn";
import { useMemo, type KeyboardEvent } from "react";
import Down from "@/components/icons/down";
import type { Category } from "@/lib/managers/category";
import type { Tag } from "@/lib/managers/tag";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
  labelClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "./ui";
import { formatRate, formatRelativeTime } from "./utils";
import type { SortBy } from "./use-tags-data";

type TagListProps = {
  tags: Tag[];
  categories: Category[];
  filter: string;
  sortBy: SortBy;
  loading: boolean;
  error: string | null;
  onFilterChange: (value: string) => void;
  onSortChange: (value: SortBy) => void;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (tag: Tag) => void;
  onDelete: (tag: Tag) => void;
};

const TagList = ({
  tags,
  categories,
  filter,
  sortBy,
  loading,
  error,
  onFilterChange,
  onSortChange,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: TagListProps) => {
  const categoryById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  const filterOptions = useMemo(
    () => [
      { value: "all", label: "ALL" },
      { value: "uncategorized", label: "UNCATEGORIZED" },
      ...categories.map((category) => ({
        value: category.id,
        label: category.name,
      })),
    ],
    [categories],
  );

  const selectedFilter =
    filterOptions.find((option) => option.value === filter) ?? filterOptions[0];

  const handleRowKeyDown = (event: KeyboardEvent<HTMLLIElement>, tag: Tag) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onEdit(tag);
    }
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <Listbox value={filter} onChange={onFilterChange}>
            <ListboxButton
              aria-label="Filter tags by category"
              className={cn(
                "flex min-w-40 cursor-pointer items-center justify-between gap-2 border border-foreground/20 bg-transparent px-2 py-1 uppercase",
                focusRing,
              )}
            >
              <span className="truncate">{selectedFilter.label}</span>
              <Down />
            </ListboxButton>
            <ListboxOptions
              anchor="bottom end"
              className="z-50 mt-1 max-h-60 min-w-40 overflow-auto border border-foreground/20 bg-background p-1"
            >
              {filterOptions.map((option) => (
                <ListboxOption
                  key={option.value}
                  value={option.value}
                  className={({ focus, selected }) =>
                    cn(
                      "cursor-pointer p-1 px-2 uppercase",
                      focus && "bg-foreground text-background",
                      selected && !focus && "bg-foreground/10",
                    )
                  }
                >
                  {option.label}
                </ListboxOption>
              ))}
            </ListboxOptions>
          </Listbox>
          <div className="flex items-center gap-1">
            <span className={cn(labelClassName, "px-1")}>sort</span>
            {(
              [
                { value: "name", label: "NAME" },
                { value: "lastUsed", label: "LAST USED" },
              ] as const
            ).map((option) => {
              const active = sortBy === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSortChange(option.value)}
                  className={cn(
                    "cursor-pointer px-2 py-1 uppercase hover:bg-foreground hover:text-background",
                    active && "bg-foreground text-background",
                    focusRing,
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && tags.length === 0 ? (
          <EmptyText>No tags yet. Press [n] to create one.</EmptyText>
        ) : null}
        {!loading && !error && tags.length > 0 ? (
          <ul className="divide-y divide-foreground/20">
            {tags.map((tag) => {
              const category = tag.categoryId
                ? categoryById.get(tag.categoryId)
                : undefined;
              const rate = formatRate(tag.billingRate);

              return (
                <li
                  key={tag.id}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    onEdit(tag);
                  }}
                  onKeyDown={(event) => handleRowKeyDown(event, tag)}
                  className={cn(
                    "flex cursor-pointer flex-wrap items-center gap-3 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background",
                    focusRing,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-4 w-4 shrink-0 border border-foreground/40",
                      !tag.color && "bg-foreground/10",
                    )}
                    style={
                      tag.color ? { backgroundColor: tag.color } : undefined
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate uppercase">{tag.name}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs uppercase">
                      <span className="text-foreground/60">
                        {category?.name ?? "UNCATEGORIZED"}
                      </span>
                      {tag.billable ? (
                        <span className="border border-foreground/40 px-1">
                          billable{rate ? ` ${rate}` : ""}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <span
                    className="text-xs text-foreground/60 uppercase"
                    title={
                      tag.lastUsedAt
                        ? tag.lastUsedAt.toLocaleString()
                        : "Never used"
                    }
                  >
                    {formatRelativeTime(tag.lastUsedAt)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onEdit(tag);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Edit ${tag.name}`}
                      className={quietButtonClassName}
                    >
                      edit
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onDelete(tag);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Delete ${tag.name}`}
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

export default TagList;
