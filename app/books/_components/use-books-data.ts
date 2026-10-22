"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookError,
  createBookManager,
  type Book,
  type BookManager,
} from "@/lib/managers/book";

export type SortBy = "name" | "lastUsed";

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof BookError) {
    return err.message;
  }

  return fallback;
}

export function useBooksData(uid: string | null) {
  const manager = useMemo<BookManager | null>(
    () => (uid ? createBookManager(uid) : null),
    [uid],
  );

  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(() => {
    if (!manager) {
      return;
    }

    const request = ++requestId.current;

    void (async () => {
      await Promise.resolve();

      if (request !== requestId.current) {
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const list = await manager.listBooks({ sortBy });

        if (request !== requestId.current) {
          return;
        }

        setBooks(list);
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your books."));
        setLoading(false);
      }
    })();
  }, [manager, sortBy]);

  useEffect(() => {
    load();

    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const reload = useCallback(() => {
    load();
  }, [load]);

  return {
    manager,
    books,
    loading,
    error,
    sortBy,
    setSortBy,
    reload,
  };
}
