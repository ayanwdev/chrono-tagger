"use client";

import {
  Label,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { cn } from "cn";
import type { KeyboardEvent } from "react";
import Down from "@/components/icons/down";
import KbdShortcut from "@/components/shortcut";
import type {
  Project,
  ProjectSortBy,
  ProjectStatus,
} from "@/lib/managers/project";
import {
  EmptyText,
  ErrorBanner,
  LoadingText,
  focusRing,
  labelClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "../../tags/_components/ui";
import { formatRelativeTime } from "../../tags/_components/utils";
import DeadlineLabel from "./DeadlineLabel";
import ProgressBar from "./ProgressBar";

type ProjectListProps = {
  projects: Project[];
  status: ProjectStatus;
  sortBy: ProjectSortBy;
  loading: boolean;
  error: string | null;
  pendingId: string | null;
  timezone: string;
  onStatusChange: (status: ProjectStatus) => void;
  onSortChange: (sortBy: ProjectSortBy) => void;
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
  onToggleComplete: (project: Project) => void;
};

const statusOptions: {
  value: ProjectStatus;
  label: string;
  shortcut: string;
}[] = [
  { value: "active", label: "ACTIVE", shortcut: "1" },
  { value: "overdue", label: "OVERDUE", shortcut: "2" },
  { value: "completed", label: "COMPLETED", shortcut: "3" },
  { value: "all", label: "ALL", shortcut: "4" },
];

const sortOptions: { value: ProjectSortBy; label: string }[] = [
  { value: "deadline", label: "DEADLINE" },
  { value: "name", label: "NAME" },
  { value: "lastUsed", label: "LAST USED" },
  { value: "completed", label: "COMPLETED" },
];

const emptyMessages: Record<ProjectStatus, string> = {
  active: "NO ACTIVE PROJECTS. PRESS [N] TO CREATE ONE.",
  overdue: "NOTHING OVERDUE.",
  completed: "NO COMPLETED PROJECTS YET.",
  all: "NO PROJECTS YET. PRESS [N] TO CREATE ONE.",
};

const rowActionClassName = cn(
  "cursor-pointer px-2 py-1 text-current uppercase opacity-80 hover:bg-background hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40",
  focusRing,
);

const ProjectList = ({
  projects,
  status,
  sortBy,
  loading,
  error,
  pendingId,
  timezone,
  onStatusChange,
  onSortChange,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
  onToggleComplete,
}: ProjectListProps) => {
  const countLabel = `${projects.length} PROJECT${projects.length === 1 ? "" : "S"}`;
  const visibleSorts = sortOptions.filter(
    (option) => option.value !== "completed" || status === "completed",
  );
  const selectedStatus =
    statusOptions.find((option) => option.value === status) ?? statusOptions[0];

  const handleRowKeyDown = (
    event: KeyboardEvent<HTMLLIElement>,
    project: Project,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onEdit(project);
    }
  };

  return (
    <div className="flex flex-col gap-0">
      {error ? (
        <div className="mb-2">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border border-foreground/20 p-2">
        <button
          type="button"
          onClick={onCreate}
          className={primaryButtonClassName}
        >
          new <KbdShortcut text="n" />
        </button>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="flex items-center gap-1">
            <Listbox value={status} onChange={onStatusChange}>
              <Label className={cn(labelClassName, "px-1")}>status</Label>
              <ListboxButton
                className={cn(
                  "flex cursor-pointer items-center gap-2 border border-foreground/20 px-1 py-1 uppercase hover:border-foreground/50",
                  focusRing,
                )}
              >
                <span className="bg-foreground px-1 text-background">
                  {selectedStatus.label}
                </span>
                <KbdShortcut text={selectedStatus.shortcut} />
                <Down />
              </ListboxButton>
              <ListboxOptions
                anchor="bottom start"
                className="z-50 mt-1 min-w-40 border border-foreground/20 bg-background p-1"
              >
                {statusOptions.map((option) => (
                  <ListboxOption
                    key={option.value}
                    value={option.value}
                    className={({ focus, selected }) =>
                      cn(
                        "flex cursor-pointer items-center justify-between gap-2 p-1 px-2 uppercase",
                        focus && "bg-foreground text-background",
                        selected && !focus && "bg-foreground/10",
                      )
                    }
                  >
                    <span>{option.label}</span>
                    <KbdShortcut text={option.shortcut} />
                  </ListboxOption>
                ))}
              </ListboxOptions>
            </Listbox>
          </div>

          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Sort projects"
          >
            <span className={cn(labelClassName, "px-1")}>sort</span>
            {visibleSorts.map((option) => {
              const active = sortBy === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSortChange(option.value)}
                  className={cn(
                    "cursor-pointer px-2 py-1 uppercase hover:bg-foreground hover:text-background",
                    active && "bg-foreground text-background",
                    focusRing,
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <span className="text-xs text-foreground/60 uppercase">
            {countLabel}
          </span>
        </div>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && projects.length === 0 ? (
          <EmptyText>{emptyMessages[status]}</EmptyText>
        ) : null}
        {!loading && !error && projects.length > 0 ? (
          <ul className="divide-y divide-foreground/20">
            {projects.map((project) => {
              const pending = pendingId === project.id;

              return (
                <li
                  key={project.id}
                  role="button"
                  tabIndex={0}
                  onClick={(event) => {
                    event.currentTarget.focus();
                    onEdit(project);
                  }}
                  onKeyDown={(event) => handleRowKeyDown(event, project)}
                  aria-busy={pending}
                  className={cn(
                    "flex cursor-pointer flex-wrap items-start gap-3 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background",
                    project.complete && "text-foreground/60",
                    focusRing,
                  )}
                >
                  <span
                    role="img"
                    aria-label={
                      project.color ? `Color ${project.color}` : "No color"
                    }
                    className={cn(
                      "mt-1 h-4 w-4 shrink-0 border border-foreground/40",
                      !project.color && "bg-foreground/10",
                    )}
                    style={
                      project.color
                        ? { backgroundColor: project.color }
                        : undefined
                    }
                  />

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="min-w-0 flex-1 truncate uppercase">
                        {project.name}
                      </p>
                      <span
                        className="text-xs uppercase opacity-60"
                        title={
                          project.lastUsedAt
                            ? project.lastUsedAt.toLocaleString()
                            : "Never used"
                        }
                      >
                        {formatRelativeTime(project.lastUsedAt)}
                      </span>
                    </div>

                    <DeadlineLabel project={project} timezone={timezone} />
                    <ProgressBar project={project} />
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onToggleComplete(project);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={
                        project.complete
                          ? `Reopen ${project.name}`
                          : `Mark ${project.name} done`
                      }
                      className={quietButtonClassName}
                    >
                      {pending
                        ? "working..."
                        : project.complete
                          ? "reopen"
                          : "done"}
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onEdit(project);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Edit ${project.name}`}
                      className={rowActionClassName}
                    >
                      edit
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={(event) => {
                        event.stopPropagation();
                        event.currentTarget.focus();
                        onDelete(project);
                      }}
                      onKeyDown={(event) => event.stopPropagation()}
                      aria-label={`Delete ${project.name}`}
                      className={rowActionClassName}
                    >
                      delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
};

export default ProjectList;
