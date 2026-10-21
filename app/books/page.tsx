"use client";

import { useCallback, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useShortcuts } from "@/components/shortcut";
import type { Book } from "@/lib/managers/book";
import BookForm from "./_components/BookForm";
import BookList from "./_components/BookList";
import { useBooksData } from "./_components/use-books-data";
import ConfirmDialog from "../tags/_components/ConfirmDialog";
import { LoadingText } from "../tags/_components/ui";

export default function Books() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const {
    manager,
    books,
    total,
    loading,
    error,
    searchInput,
    setSearchInput,
    query,
    sortBy,
    setSortBy,
    reload,
  } = useBooksData(uid);

  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [deletingBook, setDeletingBook] = useState<Book | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);

  const dialogOpen = formOpen || deletingBook !== null;

  const openNewBook = useCallback(() => {
    newButtonRef.current?.focus();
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
      "/": () => searchInputRef.current?.focus(),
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

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pt-16 pb-24 md:px-6">
      <BookList
        books={books}
        total={total}
        searchInput={searchInput}
        query={query}
        sortBy={sortBy}
        loading={loading}
        error={error}
        searchInputRef={searchInputRef}
        newButtonRef={newButtonRef}
        onSearchChange={setSearchInput}
        onSortChange={setSortBy}
        onRetry={reload}
        onCreate={openNewBook}
        onEdit={openEditBook}
        onDelete={setDeletingBook}
      />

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
