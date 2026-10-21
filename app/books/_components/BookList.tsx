"use client";

import { cn } from "cn";
import type { KeyboardEvent, RefObject } from "react";
import KbdShortcut from "@/components/shortcut";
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
  const countLabel = query
    ? `${books.length} OF ${total}`
    : `${total} BOOK${total === 1 ? "" : "S"}`;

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
    <div className="-mx-3 flex flex-col gap-0 md:mx-0">
      {error ? (
        <div className="mb-2">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}

      <div className="flex flex-col gap-2 border border-foreground/20 p-2 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div className="relative w-full md:order-2 md:min-w-48 md:flex-1">
          <input
            ref={searchInputRef}
            type="text"
            value={searchInput}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="SEARCH"
            aria-label="Search books by title or author"
            className={cn(inputClassName, searchInput ? "pr-16" : "md:pr-16")}
          />
          {!searchInput ? (
            <span className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 text-xs text-zinc-500 uppercase md:inline">
              [/]
            </span>
          ) : null}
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

        <div className="flex w-full flex-col gap-2 md:order-3 md:w-auto md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-2">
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

          <span className="text-xs text-foreground/60 uppercase">
            {countLabel}
          </span>
        </div>

        <button
          ref={newButtonRef}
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
          <EmptyText>
            No books yet.{" "}
            <span className="hidden md:inline">
              Press <KbdShortcut text="n" /> to add one.
            </span>
          </EmptyText>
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
                    "flex cursor-pointer flex-col gap-2 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background md:flex-row md:flex-wrap md:items-center md:gap-3",
                    focusRing,
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "hidden h-4 w-4 shrink-0 border border-foreground/40 md:block",
                      !book.color && "bg-foreground/10",
                    )}
                    style={
                      book.color ? { backgroundColor: book.color } : undefined
                    }
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1 md:gap-0">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0 border border-foreground/40 md:hidden",
                          !book.color && "bg-foreground/10",
                        )}
                        style={
                          book.color
                            ? { backgroundColor: book.color }
                            : undefined
                        }
                      />
                      <p
                        className="min-w-0 flex-1 truncate uppercase"
                        title={book.name}
                      >
                        {book.name}
                      </p>
                      <span
                        className="shrink-0 text-xs whitespace-nowrap uppercase opacity-60 md:hidden"
                        title={
                          book.lastUsedAt
                            ? book.lastUsedAt.toLocaleString()
                            : "Never used"
                        }
                      >
                        {formatRelativeTime(book.lastUsedAt)}
                      </span>
                    </div>
                    <p
                      className="truncate text-xs uppercase opacity-60"
                      title={authorLine || "No authors"}
                    >
                      {authorLine || "NO AUTHORS"}
                    </p>
                  </div>

                  <span
                    className="hidden text-xs whitespace-nowrap uppercase opacity-60 md:inline"
                    title={
                      book.lastUsedAt
                        ? book.lastUsedAt.toLocaleString()
                        : "Never used"
                    }
                  >
                    {formatRelativeTime(book.lastUsedAt)}
                  </span>

                  <div className="flex w-full items-stretch gap-1 md:w-auto md:shrink-0 md:flex-wrap md:items-center">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onEdit(book);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Edit ${book.name}`}
                      className={cn(
                        rowActionClassName,
                        "min-h-11 flex-1 justify-center whitespace-nowrap md:min-h-0 md:flex-none",
                      )}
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
                      className={cn(
                        rowActionClassName,
                        "min-h-11 flex-1 justify-center whitespace-nowrap md:min-h-0 md:flex-none",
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

export default BookList;
