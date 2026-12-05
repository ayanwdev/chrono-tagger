"use client";

import { doc, onSnapshot } from "firebase/firestore";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { ContentHeader } from "@/components/content/content-header";
import { ContentList } from "@/components/content/content-list";
import { ContentBadge } from "@/components/content/content-badge";
import { ContentRow } from "@/components/content/content-row";
import { LastUsed } from "@/components/last-used";
import { ProgressBar } from "@/components/progress-bar";
import { useKeybind } from "@/components/keybinds/use-keybind";
import { useDebouncedValue } from "@/components/use-debounced-value";
import { db } from "@/lib/firebase";
import { formatDuration } from "@/lib/format";
import type { KeybindId } from "@/lib/keybinds/registry";
import {
  ProjectError,
  projectProgress,
  type Project,
  type ProjectSortBy,
  type ProjectStatus,
} from "@/lib/managers/project";
import ConfirmDialog from "../tags/_components/ConfirmDialog";
import { ErrorBanner, LoadingText } from "@/components/ui";
import DeadlineLabel from "./_components/DeadlineLabel";
import ProjectForm from "./_components/ProjectForm";
import { useProjectsData } from "./_components/use-projects-data";

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

type ActionError = {
  message: string;
  retry?: () => void;
};

function ProjectProgress({ project }: { project: Project }) {
  const { percent, remainingSec, overBudget } = projectProgress(project);

  if (percent === null || project.estimateSec === undefined) {
    return (
      <p className="text-xs text-foreground/60 uppercase">
        {formatDuration(project.spentSec)} spent
      </p>
    );
  }

  const spent = formatDuration(project.spentSec);
  const estimate = formatDuration(project.estimateSec);
  const percentLabel = `${Math.round(percent)}%`;
  const overBy = formatDuration(Math.abs(remainingSec ?? 0));
  const progressLabel = overBudget
    ? `over by ${overBy}`
    : `${spent} / ${estimate}`;

  return (
    <div className="flex flex-col gap-1">
      <ProgressBar
        variant="outline"
        value={project.spentSec}
        max={project.estimateSec}
        label={`${spent} spent of ${estimate}${overBudget ? `, over by ${overBy}` : ""}`}
        valueText={`${percentLabel}, ${progressLabel}`}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground/60 uppercase">
        <span className="whitespace-nowrap">{progressLabel}</span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          {overBudget ? (
            <ContentBadge variant="inverted">over</ContentBadge>
          ) : null}
          <span>{percentLabel}</span>
        </span>
      </div>
    </div>
  );
}

const statusOptions: {
  value: ProjectStatus;
  label: string;
  keybind: KeybindId;
}[] = [
  { value: "active", label: "ACTIVE", keybind: "projects.filter-active" },
  { value: "overdue", label: "OVERDUE", keybind: "projects.filter-overdue" },
  {
    value: "completed",
    label: "COMPLETED",
    keybind: "projects.filter-completed",
  },
  { value: "all", label: "ALL", keybind: "projects.filter-all" },
];

const sortOptions: { value: ProjectSortBy; label: string }[] = [
  { value: "deadline", label: "DEADLINE" },
  { value: "name", label: "NAME" },
  { value: "lastUsed", label: "LAST USED" },
  { value: "completed", label: "COMPLETED" },
];

const emptyMessages: Record<ProjectStatus, string> = {
  active: "NO ACTIVE PROJECTS. PRESS N TO CREATE ONE.",
  overdue: "NOTHING OVERDUE.",
  completed: "NO COMPLETED PROJECTS YET.",
  all: "NO PROJECTS YET. PRESS N TO CREATE ONE.",
};

export default function Projects() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;

  const [timezone, setTimezone] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileVersion, setProfileVersion] = useState(0);

  const {
    manager,
    projects,
    status,
    sortBy,
    loading,
    error,
    setStatus,
    setSortBy,
    reload,
  } = useProjectsData(uid, timezone);

  const [searchInput, setSearchInput] = useState("");
  const query = useDebouncedValue(searchInput);

  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [actionError, setActionError] = useState<ActionError | null>(null);

  const dialogOpen = formOpen || deletingProject !== null;

  useEffect(() => {
    if (!uid) {
      return;
    }

    return onSnapshot(
      doc(db, "users", uid),
      (snapshot) => {
        if (!snapshot.exists()) {
          setTimezone(null);
          setProfileError("Could not load your timezone.");
          setProfileLoading(false);
          return;
        }

        const nextTimezone = snapshot.data().timezone;

        if (
          typeof nextTimezone !== "string" ||
          !isValidTimezone(nextTimezone)
        ) {
          setTimezone(null);
          setProfileError("Could not load your timezone.");
          setProfileLoading(false);
          return;
        }

        setTimezone(nextTimezone);
        setProfileError(null);
        setProfileLoading(false);
      },
      () => {
        setTimezone(null);
        setProfileError("Could not load your timezone.");
        setProfileLoading(false);
      },
    );
  }, [uid, profileVersion]);

  const visibleProjects = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();

    if (!term) {
      return projects;
    }

    return projects.filter((project) =>
      project.name.toLocaleLowerCase().includes(term),
    );
  }, [projects, query]);

  const visibleSorts = useMemo(
    () =>
      sortOptions.filter(
        (option) => option.value !== "completed" || status === "completed",
      ),
    [status],
  );

  const openNewProject = useCallback(() => {
    setEditingProject(null);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  const openEditProject = useCallback((project: Project) => {
    setEditingProject(project);
    setFormSession((session) => session + 1);
    setFormOpen(true);
  }, []);

  const handleSaved = useCallback(() => {
    setAnnouncement(editingProject ? "Project updated." : "Project created.");
    setFormOpen(false);
    setEditingProject(null);
    reload();
  }, [editingProject, reload]);

  const handleToggleComplete = async (project: Project) => {
    if (!manager || pendingId !== null) {
      return;
    }

    const nextComplete = !project.complete;
    setPendingId(project.id);
    setActionError(null);

    try {
      await manager.setProjectComplete(project.id, nextComplete);
      setAnnouncement(
        nextComplete ? "Project marked done." : "Project reopened.",
      );
      reload();
    } catch (err) {
      const message =
        err instanceof ProjectError
          ? err.message
          : "Could not update this project.";
      setActionError({
        message,
        retry: () => {
          void handleToggleComplete(project);
        },
      });
      setAnnouncement(message);
    } finally {
      setPendingId(null);
    }
  };

  const handleDelete = async () => {
    if (!manager || !deletingProject) {
      return;
    }

    try {
      await manager.deleteProject(deletingProject.id);
      setAnnouncement("Project deleted.");
      reload();
    } catch (err) {
      setAnnouncement(
        err instanceof ProjectError
          ? err.message
          : "Could not delete this project.",
      );
      throw err;
    }
  };

  useKeybind("content.new", openNewProject, { enabled: !dialogOpen });
  useKeybind("projects.filter-active", () => setStatus("active"), {
    enabled: !dialogOpen,
  });
  useKeybind("projects.filter-overdue", () => setStatus("overdue"), {
    enabled: !dialogOpen,
  });
  useKeybind("projects.filter-completed", () => setStatus("completed"), {
    enabled: !dialogOpen,
  });
  useKeybind("projects.filter-all", () => setStatus("all"), {
    enabled: !dialogOpen,
  });

  if (!uid || profileLoading) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-3 pt-16 pb-24 md:px-6">
        <LoadingText />
      </main>
    );
  }

  if (profileError || !timezone) {
    return (
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-3 pt-16 pb-24 md:px-6">
        <ErrorBanner
          message={profileError ?? "Could not load your timezone."}
          onRetry={() => {
            setProfileLoading(true);
            setProfileError(null);
            setProfileVersion((version) => version + 1);
          }}
        />
      </main>
    );
  }

  const state = loading
    ? "loading"
    : error
      ? "error"
      : visibleProjects.length === 0
        ? query.trim()
          ? "no-matches"
          : "empty"
        : "ready";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-3 px-3 pt-16 pb-24 md:px-6">
      {actionError ? (
        <ErrorBanner
          message={actionError.message}
          onRetry={
            actionError.retry
              ? () => {
                  setActionError(null);
                  actionError.retry?.();
                }
              : undefined
          }
        />
      ) : null}

      <div className="flex flex-col">
        <ContentHeader
          onNew={openNewProject}
          count={{
            shown: visibleProjects.length,
            total: projects.length,
            singular: "PROJECT",
            plural: "PROJECTS",
          }}
          search={{
            value: searchInput,
            onChange: setSearchInput,
            enabled: !dialogOpen,
          }}
          filter={{
            label: "STATUS",
            options: statusOptions,
            value: status,
            onChange: (value) => setStatus(value as ProjectStatus),
          }}
          sort={{
            options: visibleSorts,
            value: sortBy,
            onChange: (value) => setSortBy(value as ProjectSortBy),
          }}
        />

        <ContentList
          state={state}
          error={error}
          query={query.trim()}
          onRetry={reload}
          onClearSearch={() => setSearchInput("")}
          emptyMessage={emptyMessages[status]}
        >
          <ul className="divide-y divide-foreground/20">
            {visibleProjects.map((project) => {
              const pending = pendingId === project.id;

              return (
                <ContentRow
                  key={project.id}
                  color={project.color}
                  title={project.name}
                  subtitle={
                    <DeadlineLabel project={project} timezone={timezone} />
                  }
                  details={<ProjectProgress project={project} />}
                  trailing={<LastUsed date={project.lastUsedAt} />}
                  muted={project.complete}
                  onOpen={() => openEditProject(project)}
                  manage={{
                    ariaLabel: `Manage ${project.name}`,
                    disabled: pending,
                    items: [
                      {
                        label: "Edit",
                        disabled: pending,
                        onSelect: () => openEditProject(project),
                      },
                      {
                        label: "Delete",
                        disabled: pending,
                        onSelect: () => setDeletingProject(project),
                      },
                      {
                        label: project.complete ? "Reopen" : "Mark Done",
                        disabled: pending,
                        onSelect: () => void handleToggleComplete(project),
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
          <ProjectForm
            key={`project-form-${formSession}`}
            open={formOpen}
            project={editingProject}
            manager={manager}
            timezone={timezone}
            onClose={() => {
              setFormOpen(false);
              setEditingProject(null);
            }}
            onSaved={handleSaved}
          />
          <ConfirmDialog
            open={deletingProject !== null}
            title="Delete project"
            description={
              deletingProject
                ? `"${deletingProject.name}" will be removed. Logged time and past sessions are kept. It will no longer appear in lists or the timer picker.`
                : ""
            }
            confirmLabel="delete"
            onConfirm={handleDelete}
            onClose={() => setDeletingProject(null)}
          />
        </>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </main>
  );
}
