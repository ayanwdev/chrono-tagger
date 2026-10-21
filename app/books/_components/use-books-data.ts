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

  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [books, setBooks] = useState<Book[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(searchInput.trim());
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput]);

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
        const [list, all] = await Promise.all([
          manager.listBooks({
            sortBy,
            ...(query ? { search: query } : {}),
          }),
          query ? manager.listBooks({ sortBy }) : Promise.resolve(null),
        ]);

        if (request !== requestId.current) {
          return;
        }

        setBooks(list);
        setTotal(all ? all.length : list.length);
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your books."));
        setLoading(false);
      }
    })();
  }, [manager, query, sortBy]);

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
    total,
    loading,
    error,
    searchInput,
    setSearchInput,
    query,
    sortBy,
    setSortBy,
    reload,
  };
}
