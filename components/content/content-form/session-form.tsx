"use client";

import {
  useEffect,
  useMemo,
  useState,
  type ReactNode,
  type SubmitEvent,
} from "react";
import { useAuth } from "@/components/auth-provider";
import { useProfileTimezone } from "@/components/panel-data";
import { ContentForm } from "@/components/content/content-form/content-form";
import { ContentFormDateTime } from "@/components/content/content-form/content-form-date-time";
import { ContentFormDropdown } from "@/components/content/content-form/content-form-dropdown";
import { ContentFormHint } from "@/components/content/content-form/content-form-field";
import { ContentFormInput } from "@/components/content/content-form/content-form-input";
import { ErrorBanner, LoadingText } from "@/components/ui";
import { formatDuration } from "@/lib/format";
import { zonedDayKey, type WeekStart } from "@/lib/goal-utils";
import { createBookManager } from "@/lib/managers/book";
import { createProjectManager } from "@/lib/managers/project";
import { createTagManager } from "@/lib/managers/tag";
import {
  createSessionManager,
  SessionError,
  type Session,
  type SessionErrorField,
  type SessionManager,
} from "@/lib/managers/session";
import {
  MAX_NOTE_LENGTH,
  SELECTION_LIMITS,
  checkSessionTimes,
  computeSessionTimes,
  isCounted,
  type Pause,
} from "@/lib/session-utils";

type SessionFormField = Exclude<SessionErrorField, "pauses">;

type FieldErrors = Partial<Record<SessionFormField, string>>;

const FORM_FIELDS: SessionFormField[] = [
  "startedAt",
  "endedAt",
  "tagIds",
  "bookIds",
  "projectIds",
  "note",
];

function isFormField(field: SessionError["field"]): field is SessionFormField {
  return field !== undefined && FORM_FIELDS.includes(field as SessionFormField);
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function roundDownToMinute(date: Date): Date {
  const rounded = new Date(date);
  rounded.setSeconds(0, 0);

  return rounded;
}

/** Pauses stay attached when the times move; the manager clamps them. */
function pausesInsideRange(
  pauses: Pause[],
  startedAt: Date,
  endedAt: Date,
): Pause[] {
  return pauses.filter(
    (pause) =>
      pause.end.getTime() > startedAt.getTime() &&
      pause.start.getTime() < endedAt.getTime(),
  );
}

function durationLabel(sec: number): string {
  return sec < 60 ? `${Math.max(0, sec)}S` : formatDuration(sec);
}

type LookupItem = { id: string; name: string };
type DropdownOption = { value: string; label: string };

function buildOptions(
  items: LookupItem[],
  selected: string[],
): DropdownOption[] {
  const options = items.map((item) => ({
    value: item.id,
    label: item.name.toUpperCase(),
  }));
  const known = new Set(options.map((option) => option.value));

  // A soft-deleted selection stays selectable so it can be removed.
  for (const id of selected) {
    if (!known.has(id)) {
      options.push({ value: id, label: "DELETED" });
    }
  }

  return options;
}

type SessionFormFieldsProps = {
  open: boolean;
  onClose: () => void;
  session: Session | null;
  uid: string;
  timezone: string;
  weekStart: WeekStart;
  manager: SessionManager;
};

const SessionFormFields = ({
  open,
  onClose,
  session: editing,
  uid,
  timezone,
  weekStart,
  manager,
}: SessionFormFieldsProps) => {
  const [startedAt, setStartedAt] = useState<Date | null>(() => {
    if (editing) {
      return editing.startedAt;
    }

    const end = roundDownToMinute(new Date());

    return new Date(end.getTime() - 3_600_000);
  });
  const [endedAt, setEndedAt] = useState<Date | null>(() => {
    if (editing) {
      return editing.endedAt;
    }

    return roundDownToMinute(new Date());
  });
  const [tagIds, setTagIds] = useState<string[]>(editing?.tagIds ?? []);
  const [bookIds, setBookIds] = useState<string[]>(editing?.bookIds ?? []);
  const [projectIds, setProjectIds] = useState<string[]>(
    editing?.projectIds ?? [],
  );
  const [note, setNote] = useState(editing?.note ?? "");

  const [tags, setTags] = useState<LookupItem[]>([]);
  const [books, setBooks] = useState<LookupItem[]>([]);
  const [projects, setProjects] = useState<LookupItem[]>([]);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;

    void Promise.all([
      createTagManager(uid).listTags(),
      createBookManager(uid).listBooks(),
      createProjectManager(uid, timezone).listProjects({ status: "all" }),
    ])
      .then(([nextTags, nextBooks, nextProjects]) => {
        if (!active) return;
        setTags(nextTags);
        setBooks(nextBooks);
        setProjects(nextProjects);
      })
      .catch(() => {
        if (!active) return;
        setOptionsError(
          "Could not load your tags, books and projects. Selections are kept.",
        );
      });

    return () => {
      active = false;
    };
  }, [uid, timezone]);

  const tagOptions = useMemo(() => buildOptions(tags, tagIds), [tags, tagIds]);
  const bookOptions = useMemo(
    () => buildOptions(books, bookIds),
    [books, bookIds],
  );
  const projectOptions = useMemo(
    () => buildOptions(projects, projectIds),
    [projects, projectIds],
  );

  const pauses = useMemo(
    () =>
      editing && startedAt && endedAt
        ? pausesInsideRange(editing.pauses, startedAt, endedAt)
        : [],
    [editing, startedAt, endedAt],
  );

  const preview = useMemo(() => {
    if (!startedAt || !endedAt) {
      return null;
    }

    return computeSessionTimes({
      startedAtMs: startedAt.getTime(),
      endedAtMs: endedAt.getTime(),
      pauses,
    });
  }, [startedAt, endedAt, pauses]);

  const todayKey = zonedDayKey(new Date(), timezone);
  const noteValue = note.trim();

  const dirty = useMemo(() => {
    if (!editing) {
      return true;
    }

    return (
      startedAt?.getTime() !== editing.startedAt.getTime() ||
      endedAt?.getTime() !== editing.endedAt.getTime() ||
      !sameIds(tagIds, editing.tagIds) ||
      !sameIds(bookIds, editing.bookIds) ||
      !sameIds(projectIds, editing.projectIds) ||
      noteValue !== (editing.note ?? "")
    );
  }, [editing, startedAt, endedAt, tagIds, bookIds, projectIds, noteValue]);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const clearFieldError = (field: SessionFormField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const submit = async () => {
    if (pending || (editing !== null && !dirty)) {
      return;
    }

    const nextErrors: FieldErrors = {};

    if (!startedAt) {
      nextErrors.startedAt = "Start time is required.";
    }

    if (!endedAt) {
      nextErrors.endedAt = "End time is required.";
    }

    if (startedAt && endedAt) {
      const timeCheck = checkSessionTimes({
        startedAt,
        endedAt,
        now: new Date(),
      });

      if (!timeCheck.ok) {
        nextErrors[timeCheck.field] = timeCheck.message;
      } else {
        const computed = computeSessionTimes({
          startedAtMs: startedAt.getTime(),
          endedAtMs: endedAt.getTime(),
          pauses,
        });

        if (computed.durationSec < 1) {
          nextErrors.endedAt = "A session must be at least 1 second long.";
        }
      }
    }

    setFieldErrors(nextErrors);
    setBanner(null);

    if (Object.keys(nextErrors).length > 0 || !startedAt || !endedAt) {
      return;
    }

    setPending(true);

    try {
      if (editing) {
        // Only the changed fields are sent. Pauses are clamped to the new
        // range by the manager. Overlapping sessions are allowed (known
        // limitation); the manager does not reject them.
        const patch: Parameters<SessionManager["updateSession"]>[1] = {};

        if (startedAt.getTime() !== editing.startedAt.getTime()) {
          patch.startedAt = startedAt;
        }

        if (endedAt.getTime() !== editing.endedAt.getTime()) {
          patch.endedAt = endedAt;
        }

        if (!sameIds(tagIds, editing.tagIds)) {
          patch.tagIds = tagIds;
        }

        if (!sameIds(bookIds, editing.bookIds)) {
          patch.bookIds = bookIds;
        }

        if (!sameIds(projectIds, editing.projectIds)) {
          patch.projectIds = projectIds;
        }

        if (noteValue !== (editing.note ?? "")) {
          patch.note = noteValue.length > 0 ? noteValue : null;
        }

        await manager.updateSession(editing.id, patch);
      } else {
        await manager.createSession({
          startedAt,
          endedAt,
          tagIds,
          bookIds,
          projectIds,
          ...(noteValue.length > 0 ? { note: noteValue } : {}),
        });
      }

      onClose();
    } catch (err) {
      if (err instanceof SessionError && isFormField(err.field)) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(
          err instanceof SessionError
            ? err.message
            : "Could not save this session.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const info: ReactNode = preview ? (
    <div className="flex flex-col gap-1 text-xs uppercase">
      <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>duration {durationLabel(preview.durationSec)}</span>
        {preview.pausedSec > 0 ? (
          <span>paused {durationLabel(preview.pausedSec)}</span>
        ) : null}
        {isCounted(preview.durationSec) ? (
          <span>counted</span>
        ) : (
          <span>not counted (under 1m)</span>
        )}
      </span>
      {pauses.length > 0 ? (
        <span className="text-foreground/50">
          pauses outside the new time range are dropped.
        </span>
      ) : null}
    </div>
  ) : null;

  return (
    <ContentForm
      open={open}
      onClose={close}
      onSubmit={handleSubmit}
      onRetry={() => void submit()}
      title={editing ? "EDIT SESSION" : "NEW SESSION"}
      busy={pending}
      submitDisabled={editing !== null && !dirty}
      error={banner ?? optionsError}
      headerMeta={info}
    >
      <ContentFormDateTime
        id="session-start"
        label="START"
        value={startedAt}
        onChange={(value) => {
          setStartedAt(value);
          clearFieldError("startedAt");
        }}
        timezone={timezone}
        weekStart={weekStart}
        maxDay={todayKey}
        error={fieldErrors.startedAt}
        disabled={pending}
      />

      <ContentFormDateTime
        id="session-end"
        label="END"
        value={endedAt}
        onChange={(value) => {
          setEndedAt(value);
          clearFieldError("endedAt");
        }}
        timezone={timezone}
        weekStart={weekStart}
        maxDay={todayKey}
        error={fieldErrors.endedAt}
        disabled={pending}
      />

      <ContentFormDropdown
        label="PROJECTS"
        value={projectIds}
        onChange={(value) => {
          setProjectIds(value);
          clearFieldError("projectIds");
        }}
        options={projectOptions}
        max={SELECTION_LIMITS.projects}
        error={fieldErrors.projectIds}
        disabled={pending}
      />

      <ContentFormDropdown
        label="BOOKS"
        value={bookIds}
        onChange={(value) => {
          setBookIds(value);
          clearFieldError("bookIds");
        }}
        options={bookOptions}
        max={SELECTION_LIMITS.books}
        error={fieldErrors.bookIds}
        disabled={pending}
      />

      <ContentFormDropdown
        label="TAGS"
        value={tagIds}
        onChange={(value) => {
          setTagIds(value);
          clearFieldError("tagIds");
        }}
        options={tagOptions}
        max={SELECTION_LIMITS.tags}
        error={fieldErrors.tagIds}
        disabled={pending}
      />

      <ContentFormInput
        id="session-note"
        label="NOTE"
        value={note}
        onChange={(value) => {
          setNote(value);
          clearFieldError("note");
        }}
        maxLength={MAX_NOTE_LENGTH}
        multiline
        showCharLimit
        disabled={pending}
        placeholder="OPTIONAL NOTE"
        error={fieldErrors.note}
      />

      <ContentFormHint>
        {editing
          ? "ONLY CHANGED FIELDS ARE SAVED. OVERLAPPING SESSIONS ARE ALLOWED."
          : "TIMES USE YOUR PROFILE TIMEZONE."}
      </ContentFormHint>
    </ContentForm>
  );
};

type SessionFormProps = {
  open: boolean;
  onClose: () => void;
  /** `null` or `undefined` opens the form in create mode. */
  session?: Session | null;
};

const SessionForm = ({ open, onClose, session }: SessionFormProps) => {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { timezone, weekStart, loading, error, reload } = useProfileTimezone(
    uid,
    open,
  );

  const manager = useMemo(
    () => (uid && timezone ? createSessionManager(uid, timezone) : null),
    [uid, timezone],
  );

  const editing = session ?? null;

  if (!uid || !timezone || !manager) {
    return (
      <ContentForm
        open={open}
        onClose={onClose}
        onSubmit={(event) => event.preventDefault()}
        title={editing ? "EDIT SESSION" : "NEW SESSION"}
        submitDisabled
      >
        {loading ? <LoadingText /> : null}
        {error ? <ErrorBanner message={error} onRetry={reload} /> : null}
      </ContentForm>
    );
  }

  return (
    <SessionFormFields
      key={`${uid}:${timezone}`}
      open={open}
      onClose={onClose}
      session={editing}
      uid={uid}
      timezone={timezone}
      weekStart={weekStart ?? "mon"}
      manager={manager}
    />
  );
};

export default SessionForm;
