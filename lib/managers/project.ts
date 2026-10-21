import { FirebaseError } from "firebase/app";
import {
  Timestamp,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type QueryConstraint,
} from "firebase/firestore";
import { normalizeColor as normalizeHexColor } from "@/lib/colors";
import { db } from "@/lib/firebase";
import { newId } from "@/lib/id";

export type Project = {
  id: string;
  name: string;
  estimateSec?: number;
  spentSec: number;
  deadline: string;
  complete: boolean;
  color?: string;
  completedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};

export type CreateProjectInput = {
  name: string;
  deadline: string;
  estimateSec?: number;
  color?: string;
};

export type UpdateProjectInput = {
  name?: string;
  deadline?: string;
  estimateSec?: number | null;
  color?: string | null;
};

export type ProjectStatus = "active" | "completed" | "overdue" | "all";
export type ProjectSortBy = "deadline" | "name" | "lastUsed" | "completed";

export type ListProjectsOptions = {
  status?: ProjectStatus;
  sortBy?: ProjectSortBy;
};

export type ProjectErrorCode =
  "validation" | "not-found" | "permission-denied" | "network" | "unknown";

export class ProjectError extends Error {
  constructor(
    public code: ProjectErrorCode,
    message: string,
    public field?: "name" | "deadline" | "estimateSec" | "complete" | "color",
  ) {
    super(message);
    this.name = "ProjectError";
  }
}

export type ProjectManager = {
  createProject: (input: CreateProjectInput) => Promise<Project>;
  updateProject: (id: string, input: UpdateProjectInput) => Promise<Project>;
  setProjectComplete: (id: string, complete: boolean) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  getProject: (id: string) => Promise<Project | null>;
  listProjects: (options?: ListProjectsOptions) => Promise<Project[]>;
  listRecentProjects: (limitCount?: number) => Promise<Project[]>;
};

const MAX_ESTIMATE_SEC = 36_000_000;
const DEADLINE_RE = /^\d{4}-\d{2}-\d{2}$/;

function mapFirebaseError(err: unknown): ProjectError {
  if (err instanceof ProjectError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case "permission-denied":
        return new ProjectError(
          "permission-denied",
          "You do not have permission to perform this action.",
        );
      case "unavailable":
      case "deadline-exceeded":
        return new ProjectError(
          "network",
          "Network error. Check your connection and try again.",
        );
      case "not-found":
        return new ProjectError("not-found", "Project not found.");
    }
  }

  return new ProjectError("unknown", "Something went wrong. Please try again.");
}

function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

function todayInTimezone(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(now);
}

function normalizeName(name: unknown): string {
  const trimmed = typeof name === "string" ? name.trim() : "";

  if (trimmed.length < 1 || trimmed.length > 64) {
    throw new ProjectError(
      "validation",
      "Name must be 1-64 characters.",
      "name",
    );
  }

  return trimmed;
}

function normalizeDeadline(deadline: unknown): string {
  const value = typeof deadline === "string" ? deadline.trim() : "";
  const match = DEADLINE_RE.exec(value);

  if (!match) {
    throw new ProjectError(
      "validation",
      "Deadline must be a valid date in YYYY-MM-DD format.",
      "deadline",
    );
  }

  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new ProjectError(
      "validation",
      "Deadline must be a valid date in YYYY-MM-DD format.",
      "deadline",
    );
  }

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new ProjectError(
      "validation",
      "Deadline must be a valid date in YYYY-MM-DD format.",
      "deadline",
    );
  }

  return value;
}

function normalizeEstimateSec(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > MAX_ESTIMATE_SEC
  ) {
    throw new ProjectError(
      "validation",
      `Estimate must be between 1 and ${MAX_ESTIMATE_SEC} seconds.`,
      "estimateSec",
    );
  }

  return value;
}

function normalizeComplete(value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new ProjectError(
      "validation",
      "Complete must be true or false.",
      "complete",
    );
  }

  return value;
}

function normalizeColor(color: unknown): string {
  const value = normalizeHexColor(color);

  if (value === null) {
    throw new ProjectError(
      "validation",
      "Color must be a hex value like #RRGGBB.",
      "color",
    );
  }

  return value;
}

function toDate(value: unknown): Date {
  return value instanceof Timestamp ? value.toDate() : new Date(0);
}

function toProject(id: string, data: DocumentData): Project {
  const project: Project = {
    id,
    name: typeof data.name === "string" ? data.name : "",
    spentSec: typeof data.spentSec === "number" ? data.spentSec : 0,
    deadline: typeof data.deadline === "string" ? data.deadline : "",
    complete: data.complete === true,
    completedAt:
      data.completedAt instanceof Timestamp ? data.completedAt.toDate() : null,
    lastUsedAt:
      data.lastUsedAt instanceof Timestamp ? data.lastUsedAt.toDate() : null,
    createdAt: toDate(data.createdAt),
    modifiedAt: toDate(data.modifiedAt),
    deletedAt:
      data.deletedAt instanceof Timestamp ? data.deletedAt.toDate() : null,
  };

  if (typeof data.estimateSec === "number") {
    project.estimateSec = data.estimateSec;
  }

  if (typeof data.color === "string") project.color = data.color;

  return project;
}

function isDeleted(data: DocumentData): boolean {
  return data.deletedAt !== null && data.deletedAt !== undefined;
}

export function projectProgress(project: Project): {
  percent: number | null;
  remainingSec: number | null;
  overBudget: boolean;
} {
  if (
    project.estimateSec === undefined ||
    !Number.isFinite(project.estimateSec) ||
    project.estimateSec <= 0
  ) {
    return { percent: null, remainingSec: null, overBudget: false };
  }

  return {
    percent: (project.spentSec / project.estimateSec) * 100,
    remainingSec: project.estimateSec - project.spentSec,
    overBudget: project.spentSec > project.estimateSec,
  };
}

export function isOverdue(
  project: Project,
  timezone: string,
  now = new Date(),
): boolean {
  return !project.complete && project.deadline < todayInTimezone(timezone, now);
}

export function wasCompletedLate(
  project: Project,
  timezone: string,
): boolean | null {
  if (!project.complete || project.completedAt === null) {
    return null;
  }

  return todayInTimezone(timezone, project.completedAt) > project.deadline;
}

export function createProjectManager(
  uid: string,
  timezone: string,
): ProjectManager {
  const ownerId = typeof uid === "string" ? uid.trim() : "";
  const zone = typeof timezone === "string" ? timezone.trim() : "";

  if (!ownerId) {
    throw new ProjectError("validation", "User id is required.");
  }

  if (!zone || !isValidTimezone(zone)) {
    throw new ProjectError("validation", "Timezone is invalid.");
  }

  const projectsRef = collection(db, "users", ownerId, "projects");

  const createProject = async (input: CreateProjectInput): Promise<Project> => {
    const name = normalizeName(input?.name);
    const deadline = normalizeDeadline(input?.deadline);
    const estimateSec =
      input?.estimateSec === undefined
        ? undefined
        : normalizeEstimateSec(input.estimateSec);
    const color =
      input?.color === undefined ? undefined : normalizeColor(input.color);

    if (deadline < todayInTimezone(zone)) {
      throw new ProjectError(
        "validation",
        "Deadline cannot be in the past.",
        "deadline",
      );
    }

    try {
      const id = newId("project");
      const now = new Date();
      const project: Project = {
        id,
        name,
        spentSec: 0,
        deadline,
        complete: false,
        completedAt: null,
        lastUsedAt: null,
        createdAt: now,
        modifiedAt: now,
        deletedAt: null,
      };

      if (estimateSec !== undefined) project.estimateSec = estimateSec;
      if (color !== undefined) project.color = color;

      await setDoc(doc(projectsRef, id), {
        name,
        ...(estimateSec !== undefined ? { estimateSec } : {}),
        spentSec: 0,
        deadline,
        complete: false,
        ...(color !== undefined ? { color } : {}),
        completedAt: null,
        lastUsedAt: null,
        createdAt: serverTimestamp(),
        modifiedAt: serverTimestamp(),
        deletedAt: null,
      });

      return project;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const updateProject = async (
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project> => {
    const name =
      input?.name === undefined ? undefined : normalizeName(input.name);
    const deadline =
      input?.deadline === undefined
        ? undefined
        : normalizeDeadline(input.deadline);
    const estimateSecProvided = input?.estimateSec !== undefined;
    const estimateSec = estimateSecProvided
      ? input.estimateSec === null
        ? null
        : normalizeEstimateSec(input.estimateSec)
      : undefined;
    const colorProvided = input?.color !== undefined;
    const color = colorProvided
      ? input.color === null
        ? null
        : normalizeColor(input.color)
      : undefined;

    try {
      return await runTransaction(db, async (transaction) => {
        const projectRef = doc(projectsRef, id);
        const snapshot = await transaction.get(projectRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new ProjectError("not-found", "Project not found.");
        }

        const existing = toProject(id, snapshot.data());
        const nextName = normalizeName(name ?? existing.name);
        const nextDeadline = normalizeDeadline(deadline ?? existing.deadline);
        const nextEstimateSec = estimateSecProvided
          ? (estimateSec ?? undefined)
          : existing.estimateSec === undefined
            ? undefined
            : normalizeEstimateSec(existing.estimateSec);
        const nextColor = colorProvided
          ? (color ?? undefined)
          : existing.color === undefined
            ? undefined
            : normalizeColor(existing.color);

        if (
          deadline !== undefined &&
          nextDeadline !== existing.deadline &&
          nextDeadline < todayInTimezone(zone)
        ) {
          throw new ProjectError(
            "validation",
            "Deadline cannot be in the past.",
            "deadline",
          );
        }

        transaction.update(projectRef, {
          name: nextName,
          deadline: nextDeadline,
          ...(estimateSecProvided
            ? {
                estimateSec:
                  nextEstimateSec === undefined
                    ? deleteField()
                    : nextEstimateSec,
              }
            : {}),
          ...(colorProvided
            ? { color: nextColor === undefined ? deleteField() : nextColor }
            : {}),
          modifiedAt: serverTimestamp(),
        });

        const project: Project = {
          id: existing.id,
          name: nextName,
          spentSec: existing.spentSec,
          deadline: nextDeadline,
          complete: existing.complete,
          completedAt: existing.completedAt,
          lastUsedAt: existing.lastUsedAt,
          createdAt: existing.createdAt,
          modifiedAt: new Date(),
          deletedAt: existing.deletedAt,
        };

        if (nextEstimateSec !== undefined)
          project.estimateSec = nextEstimateSec;
        if (nextColor !== undefined) project.color = nextColor;

        return project;
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const setProjectComplete = async (
    id: string,
    complete: boolean,
  ): Promise<Project> => {
    const nextComplete = normalizeComplete(complete);

    try {
      return await runTransaction(db, async (transaction) => {
        const projectRef = doc(projectsRef, id);
        const snapshot = await transaction.get(projectRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new ProjectError("not-found", "Project not found.");
        }

        const existing = toProject(id, snapshot.data());
        const now = new Date();

        transaction.update(projectRef, {
          complete: nextComplete,
          completedAt: nextComplete ? serverTimestamp() : null,
          modifiedAt: serverTimestamp(),
        });

        return {
          ...existing,
          complete: nextComplete,
          completedAt: nextComplete ? now : null,
          modifiedAt: now,
        };
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const deleteProject = async (id: string): Promise<void> => {
    try {
      await runTransaction(db, async (transaction) => {
        const projectRef = doc(projectsRef, id);
        const snapshot = await transaction.get(projectRef);

        if (!snapshot.exists() || isDeleted(snapshot.data())) {
          throw new ProjectError("not-found", "Project not found.");
        }

        transaction.update(projectRef, {
          deletedAt: serverTimestamp(),
          modifiedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const getProject = async (id: string): Promise<Project | null> => {
    try {
      const snapshot = await getDoc(doc(projectsRef, id));

      if (!snapshot.exists() || isDeleted(snapshot.data())) return null;

      return toProject(snapshot.id, snapshot.data());
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listProjects = async ({
    status = "active",
    sortBy,
  }: ListProjectsOptions = {}): Promise<Project[]> => {
    const validStatuses: ProjectStatus[] = [
      "active",
      "completed",
      "overdue",
      "all",
    ];
    const validSorts: ProjectSortBy[] = [
      "deadline",
      "name",
      "lastUsed",
      "completed",
    ];

    if (!validStatuses.includes(status)) {
      throw new ProjectError("validation", "Status is invalid.");
    }

    if (sortBy !== undefined && !validSorts.includes(sortBy)) {
      throw new ProjectError("validation", "Sort is invalid.");
    }

    const resolvedSortBy =
      sortBy ?? (status === "completed" ? "completed" : "deadline");

    if (resolvedSortBy === "completed" && status !== "completed") {
      throw new ProjectError(
        "validation",
        "Completed sort requires completed status.",
      );
    }

    try {
      const constraints: QueryConstraint[] = [where("deletedAt", "==", null)];

      if (status === "active") {
        constraints.push(where("complete", "==", false));
      } else if (status === "completed") {
        constraints.push(where("complete", "==", true));
      } else if (status === "overdue") {
        constraints.push(where("complete", "==", false));
        constraints.push(where("deadline", "<", todayInTimezone(zone)));
      }

      if (resolvedSortBy === "deadline") {
        constraints.push(orderBy("deadline", "asc"));
      } else if (resolvedSortBy === "lastUsed") {
        constraints.push(orderBy("lastUsedAt", "desc"));
      } else if (resolvedSortBy === "completed") {
        constraints.push(orderBy("completedAt", "desc"));
      }

      const snapshot = await getDocs(query(projectsRef, ...constraints));
      const projects = snapshot.docs.map((item) =>
        toProject(item.id, item.data()),
      );

      if (resolvedSortBy === "name") {
        projects.sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
        );
      }

      return projects;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  const listRecentProjects = async (limitCount = 10): Promise<Project[]> => {
    if (!Number.isInteger(limitCount) || limitCount < 1) {
      throw new ProjectError("validation", "Limit must be a positive integer.");
    }

    try {
      const snapshot = await getDocs(
        query(
          projectsRef,
          where("deletedAt", "==", null),
          where("complete", "==", false),
          where("lastUsedAt", "!=", null),
          orderBy("lastUsedAt", "desc"),
          limit(limitCount),
        ),
      );

      return snapshot.docs.map((item) => toProject(item.id, item.data()));
    } catch (err) {
      throw mapFirebaseError(err);
    }
  };

  return {
    createProject,
    updateProject,
    setProjectComplete,
    deleteProject,
    getProject,
    listProjects,
    listRecentProjects,
  };
}

/**
 * Composite indexes required (collection group: projects):
 * - deletedAt ASC, complete ASC, deadline ASC
 *   (active/overdue lists sorted by deadline; overdue filtered by deadline)
 * - deletedAt ASC, complete ASC, lastUsedAt DESC
 *   (active/completed lists sorted by last used; recent project picker)
 * - deletedAt ASC, complete ASC, deadline ASC, lastUsedAt DESC
 *   (overdue list sorted by last used)
 * - deletedAt ASC, complete ASC, completedAt DESC
 *   (completed list sorted by completedAt)
 * - deletedAt ASC, deadline ASC
 *   (all projects sorted by deadline)
 * - deletedAt ASC, lastUsedAt DESC
 *   (all projects sorted by last used)
 *
 * Security Rules requirements:
 * - deadline matches '^\d{4}-\d{2}-\d{2}$'
 * - complete is a bool
 * - color is optional and must match '^#[0-9A-F]{6}$' when present
 * - estimateSec is an int > 0 when present
 * - spentSec is an int >= 0
 * - on client updates, spentSec may only change by a non-negative delta
 *   (session batches may increment it; spentSec is never decremented)
 *
 * Indexes: color does not add any new indexes.
 */
