"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createCategoryManager,
  type Category,
  type CategoryManager,
} from "@/lib/managers/category";
import {
  createTagManager,
  type Tag,
  type TagManager,
} from "@/lib/managers/tag";
import { errorMessage } from "@/components/utils";

export type SortBy = "name" | "lastUsed";

type Managers = {
  tags: TagManager;
  categories: CategoryManager;
};

async function readData(
  managers: Managers,
  sortBy: SortBy,
): Promise<{ tags: Tag[]; categories: Category[] }> {
  const [tags, categories] = await Promise.all([
    managers.tags.listTags({ sortBy }),
    managers.categories.listCategories(),
  ]);

  return { tags, categories };
}

export function useTagsData(uid: string | null, sortBy: SortBy) {
  const managers = useMemo(() => {
    if (!uid) {
      return null;
    }

    return {
      tags: createTagManager(uid),
      categories: createCategoryManager(uid),
    };
  }, [uid]);

  const [tags, setTags] = useState<Tag[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => {
    const request = ++requestId.current;

    if (!managers) {
      return;
    }

    void (async () => {
      try {
        const data = await readData(managers, sortBy);

        if (request !== requestId.current) {
          return;
        }

        setTags(data.tags);
        setCategories(data.categories);
        setError(null);
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your tags."));
        setLoading(false);
      }
    })();

    return () => {
      requestId.current += 1;
    };
  }, [managers, sortBy]);

  const reload = useCallback(() => {
    if (!managers) {
      return;
    }

    setLoading(true);
    setError(null);
    const request = ++requestId.current;

    void (async () => {
      try {
        const data = await readData(managers, sortBy);

        if (request !== requestId.current) {
          return;
        }

        setTags(data.tags);
        setCategories(data.categories);
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your tags."));
        setLoading(false);
      }
    })();
  }, [managers, sortBy]);

  return { tags, categories, loading, error, reload, managers };
}
