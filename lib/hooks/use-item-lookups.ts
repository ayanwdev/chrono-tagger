"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { createBookManager } from "@/lib/managers/book";
import { createCategoryManager } from "@/lib/managers/category";
import { createProjectManager } from "@/lib/managers/project";
import { createTagManager } from "@/lib/managers/tag";

export type ItemLookup = {
  name: string;
  color?: string;
};

export type ItemLookupMap = Map<string, ItemLookup>;
export type ItemLookupStatus = "idle" | "loading" | "ready" | "error";

export type ItemLookupFlags = {
  tags?: boolean;
  books?: boolean;
  categories?: boolean;
  projects?: boolean;
};

export type ItemLookupStatuses = {
  tags: ItemLookupStatus;
  books: ItemLookupStatus;
  categories: ItemLookupStatus;
  projects: ItemLookupStatus;
};

export type ItemLookups = {
  tags: ItemLookupMap;
  books: ItemLookupMap;
  categories: ItemLookupMap;
  projects: ItemLookupMap;
  status: ItemLookupStatuses;
};

const EMPTY_MAP: ItemLookupMap = new Map();
const EMPTY_STATUS: ItemLookupStatuses = {
  tags: "idle",
  books: "idle",
  categories: "idle",
  projects: "idle",
};

function toMap(
  items: Array<{ id: string; name: string; color?: string }>,
): ItemLookupMap {
  return new Map(
    items.map((item) => [
      item.id,
      item.color === undefined
        ? { name: item.name }
        : { name: item.name, color: item.color },
    ]),
  );
}

export function useItemLookups({
  tags: loadTags = false,
  books: loadBooks = false,
  categories: loadCategories = false,
  projects: loadProjects = false,
}: ItemLookupFlags = {}): ItemLookups {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const [tags, setTags] = useState<ItemLookupMap>(EMPTY_MAP);
  const [books, setBooks] = useState<ItemLookupMap>(EMPTY_MAP);
  const [categories, setCategories] = useState<ItemLookupMap>(EMPTY_MAP);
  const [projects, setProjects] = useState<ItemLookupMap>(EMPTY_MAP);
  const [status, setStatus] = useState<ItemLookupStatuses>(EMPTY_STATUS);

  useEffect(() => {
    if (!uid) {
      return;
    }

    let active = true;

    const updateStatus = (
      key: keyof ItemLookupStatuses,
      value: ItemLookupStatus,
    ) => {
      setStatus((current) => ({ ...current, [key]: value }));
    };

    if (loadTags) {
      updateStatus("tags", "loading");
      void createTagManager(uid)
        .listTags()
        .then((items) => {
          if (!active) return;
          setTags(toMap(items));
          updateStatus("tags", "ready");
        })
        .catch(() => {
          if (!active) return;
          updateStatus("tags", "error");
        });
    }

    if (loadBooks) {
      updateStatus("books", "loading");
      void createBookManager(uid)
        .listBooks()
        .then((items) => {
          if (!active) return;
          setBooks(toMap(items));
          updateStatus("books", "ready");
        })
        .catch(() => {
          if (!active) return;
          updateStatus("books", "error");
        });
    }

    if (loadCategories) {
      updateStatus("categories", "loading");
      void createCategoryManager(uid)
        .listCategories()
        .then((items) => {
          if (!active) return;
          setCategories(toMap(items));
          updateStatus("categories", "ready");
        })
        .catch(() => {
          if (!active) return;
          updateStatus("categories", "error");
        });
    }

    if (loadProjects) {
      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

      updateStatus("projects", "loading");
      void createProjectManager(uid, timezone)
        .listProjects({ status: "all" })
        .then((items) => {
          if (!active) return;
          setProjects(toMap(items));
          updateStatus("projects", "ready");
        })
        .catch(() => {
          if (!active) return;
          updateStatus("projects", "error");
        });
    }

    return () => {
      active = false;
    };
  }, [uid, loadTags, loadBooks, loadCategories, loadProjects]);

  return {
    tags: loadTags ? tags : EMPTY_MAP,
    books: loadBooks ? books : EMPTY_MAP,
    categories: loadCategories ? categories : EMPTY_MAP,
    projects: loadProjects ? projects : EMPTY_MAP,
    status,
  };
}
