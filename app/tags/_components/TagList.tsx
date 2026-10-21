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
import KbdShortcut from "@/components/shortcut";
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
    <div className="-mx-3 flex flex-col gap-0 md:mx-0">
      {error ? (
        <div className="mb-2">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}
      <div className="flex flex-col gap-2 border border-foreground/20 p-2 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div className="flex w-full flex-col gap-2 md:order-2 md:w-auto md:flex-1 md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-2">
          <Listbox value={filter} onChange={onFilterChange}>
            <ListboxButton
              aria-label="Filter tags by category"
              className={cn(
                "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border border-foreground/20 bg-transparent px-2 py-1 whitespace-nowrap uppercase md:min-h-0 md:w-auto",
                focusRing,
              )}
            >
              <span className="truncate" title={selectedFilter.label}>
                {selectedFilter.label}
              </span>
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
                      "cursor-pointer p-1 px-2 whitespace-nowrap uppercase",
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
          <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-1">
            <span className={cn(labelClassName, "px-1 whitespace-nowrap")}>
              sort
            </span>
            <div className="grid grid-cols-2 gap-1 md:flex md:items-center md:gap-1">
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
                      "min-h-11 w-full cursor-pointer px-2 py-1 whitespace-nowrap uppercase hover:bg-foreground hover:text-background md:min-h-0 md:w-auto",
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
          <span className="text-xs whitespace-nowrap text-foreground/60 uppercase">
            {tags.length} TAG{tags.length === 1 ? "" : "S"}
          </span>
        </div>

        <button
          type="button"
          onClick={onCreate}
          className={cn(
            primaryButtonClassName,
            "w-full justify-center md:order-1 md:w-auto",
          )}
        >
          new <KbdShortcut text="n" />
        </button>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && tags.length === 0 ? (
          <EmptyText>
            No tags yet.{" "}
            <span className="hidden md:inline">
              Press <KbdShortcut text="n" /> to create one.
            </span>
          </EmptyText>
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
                    "flex cursor-pointer flex-col gap-2 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background md:flex-row md:flex-wrap md:items-center md:gap-3",
                    focusRing,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "hidden h-4 w-4 shrink-0 border border-foreground/40 md:block",
                      !tag.color && "bg-foreground/10",
                    )}
                    style={
                      tag.color ? { backgroundColor: tag.color } : undefined
                    }
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1 md:gap-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0 border border-foreground/40 md:hidden",
                          !tag.color && "bg-foreground/10",
                        )}
                        style={
                          tag.color ? { backgroundColor: tag.color } : undefined
                        }
                      />
                      <p
                        className="min-w-0 flex-1 truncate uppercase"
                        title={tag.name}
                      >
                        {tag.name}
                      </p>
                      <span
                        className="shrink-0 text-xs whitespace-nowrap text-foreground/60 uppercase md:hidden"
                        title={
                          tag.lastUsedAt
                            ? tag.lastUsedAt.toLocaleString()
                            : "Never used"
                        }
                      >
                        {formatRelativeTime(tag.lastUsedAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs uppercase">
                      <span className="whitespace-nowrap text-foreground/60">
                        {category?.name ?? "UNCATEGORIZED"}
                      </span>
                      {tag.billable ? (
                        <span className="border border-foreground/40 px-1 whitespace-nowrap">
                          billable{rate ? ` ${rate}` : ""}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <span
                    className="hidden text-xs whitespace-nowrap text-foreground/60 uppercase md:inline"
                    title={
                      tag.lastUsedAt
                        ? tag.lastUsedAt.toLocaleString()
                        : "Never used"
                    }
                  >
                    {formatRelativeTime(tag.lastUsedAt)}
                  </span>
                  <div className="flex w-full items-stretch gap-1 md:w-auto md:shrink-0 md:flex-wrap md:items-center">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onEdit(tag);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Edit ${tag.name}`}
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
                        onDelete(tag);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Delete ${tag.name}`}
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

export default TagList;
