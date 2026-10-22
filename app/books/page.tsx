"use client";

import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ContentHeader } from "@/components/content/content-header";
import { ContentList } from "@/components/content/content-list";
import { ContentRow } from "@/components/content/content-row";
import { LastUsed } from "@/components/last-used";
import { useShortcuts } from "@/components/shortcut";
import { useDebouncedValue } from "@/components/use-debounced-value";
import type { Book } from "@/lib/managers/book";
import BookForm from "./_components/BookForm";
import { useBooksData } from "./_components/use-books-data";
import ConfirmDialog from "../tags/_components/ConfirmDialog";
import { LoadingText } from "../tags/_components/ui";

const sortOptions = [
  { value: "name", label: "NAME" },
  { value: "lastUsed", label: "LAST USED" },
];

export default function Books() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const { manager, books, loading, error, sortBy, setSortBy, reload } =
    useBooksData(uid);

  const [searchInput, setSearchInput] = useState("");
  const query = useDebouncedValue(searchInput);

  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [deletingBook, setDeletingBook] = useState<Book | null>(null);

  const dialogOpen = formOpen || deletingBook !== null;

  const visibleBooks = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();

    if (!term) {
      return books;
    }

    return books.filter((book) => {
      return (
        book.name.toLocaleLowerCase().includes(term) ||
        book.authors.some((author) => author.toLocaleLowerCase().includes(term))
      );
    });
  }, [books, query]);

  const openNewBook = useCallback(() => {
    setEditingBook(null);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  const openEditBook = useCallback((book: Book) => {
    setEditingBook(book);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  const handleSaved = useCallback(() => {
    setFormOpen(false);
    setEditingBook(null);
    reload();
  }, [reload]);

  const handleDelete = useCallback(async () => {
    if (!manager || !deletingBook) {
      return;
    }

    await manager.deleteBook(deletingBook.id);
    reload();
  }, [manager, deletingBook, reload]);

  useShortcuts(
    {
      n: openNewBook,
    },
    { enabled: !dialogOpen },
  );

  if (!uid) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-3 pt-16 pb-24 md:px-6">
        <LoadingText />
      </main>
    );
  }

  const state = loading
    ? "loading"
    : error
      ? "error"
      : visibleBooks.length === 0
        ? query.trim()
          ? "no-matches"
          : "empty"
        : "ready";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pt-16 pb-24 md:px-6">
      <div className="flex flex-col">
        <ContentHeader
          onNew={openNewBook}
          count={{
            shown: visibleBooks.length,
            total: books.length,
            singular: "BOOK",
            plural: "BOOKS",
          }}
          search={{
            value: searchInput,
            onChange: setSearchInput,
            enabled: !dialogOpen,
          }}
          sort={{
            options: sortOptions,
            value: sortBy,
            onChange: (value) => setSortBy(value as typeof sortBy),
          }}
        />

        <ContentList
          state={state}
          error={error}
          query={query.trim()}
          onRetry={reload}
          onClearSearch={() => setSearchInput("")}
          emptyMessage="No books yet. Press N to add one."
        >
          <ul className="divide-y divide-foreground/20">
            {visibleBooks.map((book) => {
              const authorLine = book.authors.join(", ");

              return (
                <ContentRow
                  key={book.id}
                  color={book.color}
                  title={book.name}
                  subtitle={authorLine || "NO AUTHORS"}
                  trailing={<LastUsed date={book.lastUsedAt} />}
                  onOpen={() => openEditBook(book)}
                  manage={{
                    ariaLabel: `Manage ${book.name}`,
                    items: [
                      {
                        label: "Edit",
                        onSelect: () => openEditBook(book),
                      },
                      {
                        label: "Delete",
                        onSelect: () => setDeletingBook(book),
                      },
                    ],
                  }}
                />
              );
            })}
          </ul>
        </ContentList>
      </div>

      {manager ? (
        <>
          <BookForm
            key={`book-form-${formSession}`}
            open={formOpen}
            book={editingBook}
            manager={manager}
            onClose={() => {
              setFormOpen(false);
              setEditingBook(null);
            }}
            onSaved={handleSaved}
          />
          <ConfirmDialog
            open={deletingBook !== null}
            title="Delete book"
            description={
              deletingBook
                ? `"${deletingBook.name}" will be removed from your books. Past sessions that used this book are kept.`
                : ""
            }
            confirmLabel="delete"
            onConfirm={handleDelete}
            onClose={() => setDeletingBook(null)}
          />
        </>
      ) : null}
    </main>
  );
}
