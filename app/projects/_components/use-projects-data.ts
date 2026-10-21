"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ProjectError,
  createProjectManager,
  type Project,
  type ProjectManager,
  type ProjectSortBy,
  type ProjectStatus,
} from "@/lib/managers/project";

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ProjectError) {
    return err.message;
  }

  return fallback;
}

export function useProjectsData(uid: string | null, timezone: string | null) {
  const manager = useMemo<ProjectManager | null>(
    () => (uid && timezone ? createProjectManager(uid, timezone) : null),
    [uid, timezone],
  );

  const [status, setStatusState] = useState<ProjectStatus>("active");
  const [sortBy, setSortByState] = useState<ProjectSortBy>("deadline");
  const [projects, setProjects] = useState<Project[]>([]);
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
        const list = await manager.listProjects({ status, sortBy });

        if (request !== requestId.current) {
          return;
        }

        setProjects(list);
        setLoading(false);
      } catch (err) {
        if (request !== requestId.current) {
          return;
        }

        setError(errorMessage(err, "Could not load your projects."));
        setLoading(false);
      }
    })();
  }, [manager, status, sortBy]);

  useEffect(() => {
    load();

    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const reload = useCallback(() => {
    load();
  }, [load]);

  const setStatus = useCallback((next: ProjectStatus) => {
    setStatusState(next);
    setSortByState((current) => {
      if (next === "completed") {
        return "completed";
      }

      return current === "completed" ? "deadline" : current;
    });
  }, []);

  const setSortBy = useCallback((next: ProjectSortBy) => {
    setSortByState(next);
  }, []);

  return {
    manager,
    projects,
    status,
    sortBy,
    loading,
    error,
    setStatus,
    setSortBy,
    reload,
  };
}
