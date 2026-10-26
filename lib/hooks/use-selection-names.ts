"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useProfileTimezone } from "@/components/panel-data";
import { createBookManager } from "@/lib/managers/book";
import { createProjectManager } from "@/lib/managers/project";
import { createTagManager } from "@/lib/managers/tag";
import type { TimerSelection } from "@/lib/managers/timer";

type CachedItem = {
  name: string | null;
  color?: string;
};

type ItemCache = Record<string, CachedItem | null>;
type FailureCache = Record<string, true>;

type ResolvedItem = CachedItem & {
  id: string;
};

export function useSelectionNames(selection: TimerSelection) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { timezone } = useProfileTimezone(uid, true);

  const tagManager = useMemo(() => (uid ? createTagManager(uid) : null), [uid]);
  const bookManager = useMemo(
    () => (uid ? createBookManager(uid) : null),
    [uid],
  );
  const projectManager = useMemo(
    () => (uid && timezone ? createProjectManager(uid, timezone) : null),
    [uid, timezone],
  );

  const [cache, setCache] = useState<ItemCache>({});
  const [failed, setFailed] = useState<FailureCache>({});

  const tagIdsKey = selection.tagIds.join("|");
  const bookIdsKey = selection.bookIds.join("|");
  const projectIdsKey = selection.projectIds.join("|");

  useEffect(() => {
    const tagIds = tagIdsKey ? tagIdsKey.split("|") : [];
    const bookIds = bookIdsKey ? bookIdsKey.split("|") : [];
    const projectIds = projectIdsKey ? projectIdsKey.split("|") : [];
    const pendingTagIds = tagManager
      ? tagIds.filter((id) => !(id in cache))
      : [];
    const pendingBookIds = bookManager
      ? bookIds.filter((id) => !(id in cache))
      : [];
    const pendingProjectIds = projectManager
      ? projectIds.filter((id) => !(id in cache))
      : [];
    const ids = [...pendingTagIds, ...pendingBookIds, ...pendingProjectIds];

    if (ids.length === 0) {
      return;
    }

    const requests: Array<Promise<ResolvedItem>> = [
      ...pendingTagIds.map((id) =>
        tagManager!.getTag(id).then((tag) => ({
          id,
          name: tag?.name ?? null,
          color: tag?.color,
        })),
      ),
      ...pendingBookIds.map((id) =>
        bookManager!.getBook(id).then((book) => ({
          id,
          name: book?.name ?? null,
          color: book?.color,
        })),
      ),
      ...pendingProjectIds.map((id) =>
        projectManager!.getProject(id).then((project) => ({
          id,
          name: project?.name ?? null,
          color: project?.color,
        })),
      ),
    ];

    void Promise.allSettled(requests).then((results) => {
      const resolved: ItemCache = {};
      const rejected: FailureCache = {};

      results.forEach((result, index) => {
        const id = ids[index];

        if (result.status === "fulfilled") {
          resolved[id] = {
            name: result.value.name,
            color: result.value.color,
          };
        } else {
          rejected[id] = true;
        }
      });

      setCache((current) => {
        let changed = false;
        const next = { ...current };

        for (const [id, item] of Object.entries(resolved)) {
          const previous = current[id];

          if (
            !(id in current) ||
            previous?.name !== item?.name ||
            previous?.color !== item?.color
          ) {
            next[id] = item;
            changed = true;
          }
        }

        return changed ? next : current;
      });

      setFailed((current) => {
        let changed = false;
        const next = { ...current };

        for (const id of Object.keys(resolved)) {
          if (id in next) {
            delete next[id];
            changed = true;
          }
        }

        for (const id of Object.keys(rejected)) {
          if (!(id in next)) {
            next[id] = true;
            changed = true;
          }
        }

        return changed ? next : current;
      });
    });
  }, [
    tagManager,
    bookManager,
    projectManager,
    tagIdsKey,
    bookIdsKey,
    projectIdsKey,
    cache,
  ]);

  const itemFor = useCallback(
    (id: string) => {
      if (id in cache) {
        const item = cache[id];

        return {
          id,
          name: item?.name ?? "DELETED",
          color: item?.color,
        };
      }

      return {
        id,
        name: failed[id] ? "?" : "…",
        color: undefined,
      };
    },
    [cache, failed],
  );

  const tags = useMemo(
    () => selection.tagIds.map(itemFor),
    [selection.tagIds, itemFor],
  );
  const books = useMemo(
    () => selection.bookIds.map(itemFor),
    [selection.bookIds, itemFor],
  );
  const projects = useMemo(
    () => selection.projectIds.map(itemFor),
    [selection.projectIds, itemFor],
  );

  return { tags, books, projects };
}
