"use client";

import { cn } from "cn";
import type { KeyboardEvent, RefObject } from "react";
import type { Book } from "@/lib/managers/book";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
  inputClassName,
  labelClassName,
  primaryButtonClassName,
} from "../../tags/_components/ui";
import { formatRelativeTime } from "../../tags/_components/utils";
import type { SortBy } from "./use-books-data";

type BookListProps = {
  books: Book[];
  total: number;
  searchInput: string;
  query: string;
  sortBy: SortBy;
  loading: boolean;
  error: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  newButtonRef: RefObject<HTMLButtonElement | null>;
  onSearchChange: (value: string) => void;
  onSortChange: (value: SortBy) => void;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (book: Book) => void;
  onDelete: (book: Book) => void;
};

const rowActionClassName = cn(
  "cursor-pointer px-2 py-1 text-current uppercase opacity-80 hover:bg-background hover:text-foreground",
  focusRing,
);

const BookList = ({
  books,
  total,
  searchInput,
  query,
  sortBy,
  loading,
  error,
  searchInputRef,
  newButtonRef,
  onSearchChange,
  onSortChange,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: BookListProps) => {
  const countLabel = query ? `${books.length} OF ${total}` : `${total} BOOKS`;

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLLIElement>,
    book: Book,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onEdit(book);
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
          ref={newButtonRef}
          type="button"
          onClick={onCreate}
          className={primaryButtonClassName}
        >
          new <span className="ml-2 text-zinc-400">[n]</span>
        </button>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="relative min-w-48 flex-1">
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="SEARCH TITLE OR AUTHOR [/]"
              aria-label="Search books by title or author"
              className={cn(inputClassName, searchInput && "pr-16")}
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className={cn(
                  "absolute top-1/2 right-1 -translate-y-1/2 px-1 py-1 text-xs uppercase hover:bg-foreground hover:text-background",
                  focusRing,
                )}
              >
                clear
              </button>
            ) : null}
          </div>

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

          <span className="text-xs text-foreground/60 uppercase">
            {countLabel}
          </span>
        </div>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && books.length === 0 && query ? (
          <div className="flex flex-col items-start gap-2 p-4">
            <p className="text-sm text-foreground/60 uppercase">
              no matches for &quot;{query}&quot;.
            </p>
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className={rowActionClassName}
            >
              clear search
            </button>
          </div>
        ) : null}
        {!loading && !error && books.length === 0 && !query ? (
          <EmptyText>No books yet. Press [n] to add one.</EmptyText>
        ) : null}
        {!loading && !error && books.length > 0 ? (
          <ul className="divide-y divide-foreground/20">
            {books.map((book) => {
              const authorLine = book.authors.join(", ");

              return (
                <li
                  key={book.id}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    onEdit(book);
                  }}
                  onKeyDown={(event) => handleRowKeyDown(event, book)}
                  className={cn(
                    "flex cursor-pointer flex-wrap items-center gap-3 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background",
                    focusRing,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-4 w-4 shrink-0 border border-foreground/40",
                      !book.color && "bg-foreground/10",
                    )}
                    style={
                      book.color ? { backgroundColor: book.color } : undefined
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate uppercase">{book.name}</p>
                    <p
                      className="truncate text-xs uppercase opacity-60"
                      title={authorLine || "No authors"}
                    >
                      {authorLine || "NO AUTHORS"}
                    </p>
                  </div>

                  <span
                    className="text-xs uppercase opacity-60"
                    title={
                      book.lastUsedAt
                        ? book.lastUsedAt.toLocaleString()
                        : "Never used"
                    }
                  >
                    {formatRelativeTime(book.lastUsedAt)}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onEdit(book);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Edit ${book.name}`}
                      className={rowActionClassName}
                    >
                      edit
                    </button>
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onDelete(book);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Delete ${book.name}`}
                      className={rowActionClassName}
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

export default BookList;
