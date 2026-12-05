"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "@/components/utils";
import { db } from "@/lib/firebase";
import type { WeekStart } from "@/lib/goal-utils";
import {
  createBookManager,
  type Book,
  type BookManager,
} from "@/lib/managers/book";
import {
  createCategoryManager,
  type Category,
  type CategoryManager,
} from "@/lib/managers/category";
import {
  createProjectManager,
  type Project,
  type ProjectManager,
} from "@/lib/managers/project";
import {
  createTagManager,
  type Tag,
  type TagManager,
} from "@/lib/managers/tag";

type Managers = {
  tags: TagManager;
  books: BookManager;
  categories: CategoryManager;
  projects: ProjectManager | null;
};

export type PanelErrors = {
  tags?: string;
  books?: string;
  projects?: string;
};

export type PanelData = {
  tags: Tag[] | null;
  books: Book[] | null;
  projects: Project[] | null;
  categories: Category[] | null;
  errors: PanelErrors;
  loading: boolean;
  reload: () => void;
  markLoading: () => void;
};

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

const WEEK_STARTS: WeekStart[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

function isWeekStart(value: unknown): value is WeekStart {
  return typeof value === "string" && WEEK_STARTS.includes(value as WeekStart);
}

export function useProfileTimezone(uid: string | null, open: boolean) {
  const [timezone, setTimezone] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState<WeekStart | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    setVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!open || !uid) {
      return;
    }

    return onSnapshot(
      doc(db, "users", uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setTimezone(null);
          setError("Could not load your timezone.");
          setLoading(false);
          return;
        }

        const nextTimezone = snapshot.data().timezone;
        const nextWeekStart = snapshot.data().weekStart;

        if (
          typeof nextTimezone !== "string" ||
          !isValidTimezone(nextTimezone)
        ) {
          setTimezone(null);
          setError("Could not load your timezone.");
          setLoading(false);
          return;
        }

        setTimezone(nextTimezone);
        setWeekStart(isWeekStart(nextWeekStart) ? nextWeekStart : "mon");
        setError(null);
        setLoading(false);
      },
      () => {
        setTimezone(null);
        setError("Could not load your timezone.");
        setLoading(false);
      },
    );
  }, [open, uid, version]);

  return { timezone, weekStart, loading, error, reload };
}

export function usePanelData(
  uid: string | null,
  timezone: string | null,
  open: boolean,
): PanelData {
  const managers = useMemo<Managers | null>(() => {
    if (!uid) {
      return null;
    }

    return {
      tags: createTagManager(uid),
      books: createBookManager(uid),
      categories: createCategoryManager(uid),
      projects: timezone ? createProjectManager(uid, timezone) : null,
    };
  }, [uid, timezone]);

  const [tags, setTags] = useState<Tag[] | null>(null);
  const [books, setBooks] = useState<Book[] | null>(null);
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [errors, setErrors] = useState<PanelErrors>({});
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);

  const markLoading = useCallback(() => {
    setLoading(true);
    setErrors({});
  }, []);

  const load = useCallback(() => {
    if (!managers) {
      return;
    }

    const request = ++requestId.current;

    void (async () => {
      await Promise.resolve();

      if (request !== requestId.current) {
        return;
      }

      setLoading(true);
      setErrors({});

      const [tagResult, bookResult, projectResult, categoryResult] =
        await Promise.allSettled([
          managers.tags.listTags({ sortBy: "lastUsed" }),
          managers.books.listBooks({ sortBy: "lastUsed" }),
          managers.projects
            ? managers.projects.listProjects({
                status: "active",
                sortBy: "lastUsed",
              })
            : Promise.resolve(null),
          managers.categories.listCategories(),
        ]);

      if (request !== requestId.current) {
        return;
      }

      const nextErrors: PanelErrors = {};

      if (tagResult.status === "fulfilled") {
        setTags(tagResult.value);
      } else {
        nextErrors.tags = errorMessage(
          tagResult.reason,
          "Could not load your tags.",
        );
      }

      if (bookResult.status === "fulfilled") {
        setBooks(bookResult.value);
      } else {
        nextErrors.books = errorMessage(
          bookResult.reason,
          "Could not load your books.",
        );
      }

      if (projectResult.status === "fulfilled") {
        if (projectResult.value !== null) {
          setProjects(projectResult.value);
        }
      } else {
        nextErrors.projects = errorMessage(
          projectResult.reason,
          "Could not load your projects.",
        );
      }

      if (categoryResult.status === "fulfilled") {
        setCategories(categoryResult.value);
      }

      setErrors(nextErrors);
      setLoading(false);
    })();
  }, [managers]);

  useEffect(() => {
    if (!open) {
      requestId.current += 1;
      return;
    }

    load();

    return () => {
      requestId.current += 1;
    };
  }, [open, load]);

  return {
    tags,
    books,
    projects,
    categories,
    errors,
    loading,
    reload: load,
    markLoading,
  };
}
