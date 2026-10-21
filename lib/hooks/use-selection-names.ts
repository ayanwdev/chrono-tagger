"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { useProfileTimezone } from "@/components/panel-data";
import { createBookManager } from "@/lib/managers/book";
import { createProjectManager } from "@/lib/managers/project";
import { createTagManager } from "@/lib/managers/tag";
import type { TimerSelection } from "@/lib/managers/timer";

type NameCache = Record<string, string | null>;
type FailureCache = Record<string, true>;

type ResolvedName = {
  id: string;
  name: string | null;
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

  const [cache, setCache] = useState<NameCache>({});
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

    const requests: Array<Promise<ResolvedName>> = [
      ...pendingTagIds.map((id) =>
        tagManager!.getTag(id).then((tag) => ({
          id,
          name: tag?.name ?? null,
        })),
      ),
      ...pendingBookIds.map((id) =>
        bookManager!.getBook(id).then((book) => ({
          id,
          name: book?.name ?? null,
        })),
      ),
      ...pendingProjectIds.map((id) =>
        projectManager!.getProject(id).then((project) => ({
          id,
          name: project?.name ?? null,
        })),
      ),
    ];

    void Promise.allSettled(requests).then((results) => {
      const resolved: NameCache = {};
      const rejected: FailureCache = {};

      results.forEach((result, index) => {
        const id = ids[index];

        if (result.status === "fulfilled") {
          resolved[id] = result.value.name;
        } else {
          rejected[id] = true;
        }
      });

      setCache((current) => {
        let changed = false;
        const next = { ...current };

        for (const [id, name] of Object.entries(resolved)) {
          if (!(id in current) || current[id] !== name) {
            next[id] = name;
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

  const nameFor = (id: string): string => {
    if (id in cache) {
      return cache[id] ?? "DELETED";
    }

    return failed[id] ? "?" : "…";
  };

  return {
    tags: selection.tagIds.map(nameFor),
    books: selection.bookIds.map(nameFor),
    projects: selection.projectIds.map(nameFor),
  };
}
