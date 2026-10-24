"use client";

import { useTheme } from "next-themes";
import { cn } from "cn";
import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import KbdShortcut from "@/components/shortcut";
import {
  ProjectError,
  type Project,
  type ProjectManager,
} from "@/lib/managers/project";
import {
  formatDateInTimezone,
  formatDuration,
  parseDuration,
} from "@/lib/format";
import ColorPicker from "../../tags/_components/ColorPicker";
import {
  ErrorBanner,
  FieldError,
  Modal,
  dialogButtonClassName,
  dialogFooterClassName,
  fieldClassName,
  inputClassName,
  labelClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "../../tags/_components/ui";
import { formatRelativeTime } from "@/lib/format";
import { isHexColor } from "../../tags/_components/utils";
import DeadlineInput from "./DeadlineInput";
import { DurationInput } from "@/components/duration-input";

const MAX_NAME = 64;
const ESTIMATE_ERROR =
  "Enter a duration like 2h30m, 90m, 1.5h or 2:30, up to 10,000 hours.";

type ProjectFormField = "name" | "deadline" | "estimateSec" | "color";
type FieldErrors = Partial<Record<ProjectFormField, string>>;

const FORM_FIELDS: ProjectFormField[] = [
  "name",
  "deadline",
  "estimateSec",
  "color",
];

function isFormField(field: ProjectError["field"]): field is ProjectFormField {
  return field !== undefined && FORM_FIELDS.includes(field as ProjectFormField);
}

type ProjectFormProps = {
  open: boolean;
  project: Project | null;
  manager: ProjectManager;
  timezone: string;
  onClose: () => void;
  onSaved: () => void;
};

const ProjectForm = ({
  open,
  project,
  manager,
  timezone,
  onClose,
  onSaved,
}: ProjectFormProps) => {
  const { resolvedTheme } = useTheme();
  const today = useMemo(
    () => formatDateInTimezone(new Date(), timezone),
    [timezone],
  );

  const [name, setName] = useState(project?.name ?? "");
  const [deadline, setDeadline] = useState(project?.deadline ?? today);
  const [estimate, setEstimate] = useState(
    project?.estimateSec !== undefined
      ? formatDuration(project.estimateSec)
      : "",
  );
  const [color, setColor] = useState(project?.color ?? "");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const deadlineChanged = project === null || deadline !== project.deadline;

  const dirty = useMemo(() => {
    if (!project) {
      return true;
    }

    const estimateValue = estimate.trim();
    const currentEstimate = estimateValue ? parseDuration(estimateValue) : null;
    const initialEstimate = project.estimateSec ?? null;
    const estimateChanged = estimateValue
      ? currentEstimate === null || currentEstimate !== initialEstimate
      : initialEstimate !== null;

    return (
      name.trim() !== project.name ||
      deadline !== project.deadline ||
      estimateChanged ||
      color.trim().toUpperCase() !== (project.color ?? "").toUpperCase()
    );
  }, [project, name, deadline, estimate, color]);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const clearFieldError = (field: ProjectFormField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const submit = async () => {
    if (pending || (project !== null && !dirty)) {
      return;
    }

    const trimmedName = name.trim();
    const estimateValue = estimate.trim();
    const parsedEstimate = estimateValue ? parseDuration(estimateValue) : null;
    const colorValue = color.trim();
    const nextErrors: FieldErrors = {};

    if (trimmedName.length < 1 || trimmedName.length > MAX_NAME) {
      nextErrors.name = `Name must be 1-${MAX_NAME} characters.`;
    }

    if (!deadline) {
      nextErrors.deadline = "Deadline is required.";
    } else if (deadlineChanged && deadline < today) {
      nextErrors.deadline = "Deadline cannot be in the past.";
    }

    if (estimateValue && parsedEstimate === null) {
      nextErrors.estimateSec = ESTIMATE_ERROR;
    }

    if (colorValue && !isHexColor(colorValue)) {
      nextErrors.color = "Color must be a hex value like #RRGGBB.";
    }

    setFieldErrors(nextErrors);
    setBanner(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setPending(true);

    try {
      const colorPayload = colorValue ? colorValue.toUpperCase() : null;

      if (project) {
        await manager.updateProject(project.id, {
          name: trimmedName,
          deadline,
          estimateSec: parsedEstimate,
          color: colorPayload,
        });
      } else {
        await manager.createProject({
          name: trimmedName,
          deadline,
          ...(parsedEstimate !== null ? { estimateSec: parsedEstimate } : {}),
          ...(colorPayload ? { color: colorPayload } : {}),
        });
      }

      onSaved();
    } catch (err) {
      if (err instanceof ProjectError && isFormField(err.field)) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(
          err instanceof ProjectError
            ? err.message
            : "Could not save this project.",
        );
      }
    } finally {
      setPending(false);
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submit();
    }
  };

  return (
    <Modal
      open={open}
      title={project ? "Edit project" : "New project"}
      onClose={close}
    >
      <div className="flex flex-col gap-4">
        {banner ? (
          <ErrorBanner message={banner} onRetry={() => void submit()} />
        ) : null}
        {project ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/60 uppercase">
            <span>spent {formatDuration(project.spentSec)}</span>
            <span>last used {formatRelativeTime(project.lastUsedAt)}</span>
          </div>
        ) : null}
        <form
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
          className="flex flex-col gap-4"
        >
          <div className={fieldClassName}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="project-name" className={labelClassName}>
                name
              </label>
              <span className="text-xs text-foreground/60">
                {name.length}/{MAX_NAME}
              </span>
            </div>
            <input
              id="project-name"
              type="text"
              value={name}
              maxLength={MAX_NAME}
              autoFocus
              disabled={pending}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError("name");
              }}
              placeholder="PROJECT NAME"
              aria-invalid={!!fieldErrors.name}
              className={inputClassName}
            />
            <FieldError>{fieldErrors.name}</FieldError>
          </div>

          <div className={fieldClassName}>
            <label htmlFor="project-deadline" className={labelClassName}>
              deadline
            </label>
            <DeadlineInput
              id="project-deadline"
              value={deadline}
              min={deadlineChanged ? today : undefined}
              onChange={(value) => {
                setDeadline(value);
                clearFieldError("deadline");
              }}
              error={fieldErrors.deadline}
              disabled={pending}
              colorScheme={resolvedTheme === "light" ? "light" : "dark"}
            />
          </div>

          <div className={fieldClassName}>
            <span className={labelClassName}>estimate</span>
            <DurationInput
              value={estimate}
              onChange={(value) => {
                setEstimate(value);
                clearFieldError("estimateSec");
              }}
              error={fieldErrors.estimateSec}
              disabled={pending}
            />
          </div>

          <div className={fieldClassName}>
            <span className={labelClassName}>color</span>
            <ColorPicker
              value={color}
              onChange={(value) => {
                setColor(value);
                clearFieldError("color");
              }}
              error={fieldErrors.color}
            />
          </div>

          <div className={dialogFooterClassName}>
            <button
              type="button"
              onClick={close}
              disabled={pending}
              className={cn(quietButtonClassName, dialogButtonClassName)}
            >
              cancel <KbdShortcut text="esc" />
            </button>
            <button
              type="submit"
              disabled={pending || (project !== null && !dirty)}
              className={cn(primaryButtonClassName, dialogButtonClassName)}
            >
              {pending ? "saving..." : "save"}
              <KbdShortcut text="ctrl+enter" />
            </button>
          </div>
        </form>
      </div>
    </Modal>
  );
};

export default ProjectForm;
