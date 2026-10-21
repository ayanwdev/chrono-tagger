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
  active: "NO ACTIVE PROJECTS.",
  overdue: "NOTHING OVERDUE.",
  completed: "NO COMPLETED PROJECTS YET.",
  all: "NO PROJECTS YET.",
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
    <div className="-mx-3 flex flex-col gap-0 md:mx-0">
      {error ? (
        <div className="mb-2">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : null}

      <div className="flex flex-col gap-2 border border-foreground/20 p-2 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <div className="flex w-full flex-col gap-2 md:order-2 md:w-auto md:flex-1 md:flex-row md:flex-wrap md:items-center md:justify-end md:gap-2">
          <div className="flex w-full flex-col gap-1 md:w-auto md:flex-row md:items-center md:gap-1">
            <Listbox value={status} onChange={onStatusChange}>
              <Label className={cn(labelClassName, "px-1 whitespace-nowrap")}>
                status
              </Label>
              <ListboxButton
                className={cn(
                  "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 border border-foreground/20 px-1 py-1 whitespace-nowrap uppercase hover:border-foreground/50 md:min-h-0 md:w-auto",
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
                        "flex cursor-pointer items-center justify-between gap-2 p-1 px-2 whitespace-nowrap uppercase",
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

          <div className="flex flex-col gap-1 md:flex-row md:items-center md:gap-1">
            <span className={cn(labelClassName, "px-1 whitespace-nowrap")}>
              sort
            </span>
            <div
              className="grid grid-cols-2 gap-1 md:flex md:items-center md:gap-1"
              role="group"
              aria-label="Sort projects"
            >
              {visibleSorts.map((option) => {
                const active = sortBy === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSortChange(option.value)}
                    className={cn(
                      "min-h-11 w-full cursor-pointer px-2 py-1 whitespace-nowrap uppercase hover:bg-foreground hover:text-background md:min-h-0 md:w-auto",
                      active && "bg-foreground text-background",
                      focusRing,
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <span className="text-xs text-foreground/60 uppercase">
            {countLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onCreate}
          className={cn(
            primaryButtonClassName,
            "w-full justify-center md:order-1 md:w-auto",
          )}
        >
          new <KbdShortcut text="n" />
        </button>
      </div>

      <div className="border-x border-b border-foreground/20">
        {loading ? <LoadingText /> : null}
        {!loading && !error && projects.length === 0 ? (
          <EmptyText>
            {emptyMessages[status]}
            {status === "active" || status === "all" ? (
              <span className="hidden md:inline">
                {" "}
                PRESS <KbdShortcut text="n" /> TO CREATE ONE.
              </span>
            ) : null}
          </EmptyText>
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
                    "flex cursor-pointer flex-col gap-2 p-2 hover:bg-foreground/10 focus-visible:bg-foreground focus-visible:text-background md:flex-row md:flex-wrap md:items-start md:gap-3",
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
                      "mt-1 hidden h-4 w-4 shrink-0 border border-foreground/40 md:block",
                      !project.color && "bg-foreground/10",
                    )}
                    style={
                      project.color
                        ? { backgroundColor: project.color }
                        : undefined
                    }
                  />

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        role="img"
                        aria-label={
                          project.color ? `Color ${project.color}` : "No color"
                        }
                        className={cn(
                          "mt-0.5 h-4 w-4 shrink-0 border border-foreground/40 md:hidden",
                          !project.color && "bg-foreground/10",
                        )}
                        style={
                          project.color
                            ? { backgroundColor: project.color }
                            : undefined
                        }
                      />
                      <p
                        className="min-w-0 flex-1 truncate uppercase"
                        title={project.name}
                      >
                        {project.name}
                      </p>
                      <span
                        className="shrink-0 text-xs whitespace-nowrap uppercase opacity-60"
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

                  <div className="flex w-full items-stretch gap-1 md:w-auto md:shrink-0 md:flex-wrap md:items-center">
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
                      className={cn(
                        quietButtonClassName,
                        "flex-1 justify-center whitespace-nowrap md:flex-none",
                      )}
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
                      className={cn(
                        rowActionClassName,
                        "min-h-11 flex-1 justify-center whitespace-nowrap md:min-h-0 md:flex-none",
                      )}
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
                      className={cn(
                        rowActionClassName,
                        "min-h-11 flex-1 justify-center whitespace-nowrap md:min-h-0 md:flex-none",
                      )}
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
