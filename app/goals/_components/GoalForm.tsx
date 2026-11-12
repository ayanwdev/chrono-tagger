"use client";

import { useMemo, useState, type SubmitEvent } from "react";
import { ContentForm } from "@/components/content/content-form/content-form";
import { ContentFormDuration } from "@/components/content/content-form/content-form-duration";
import {
  ContentFormField,
  ContentFormHint,
} from "@/components/content/content-form/content-form-field";
import { ContentFormInput } from "@/components/content/content-form/content-form-input";
import { ContentFormSegmented } from "@/components/content/content-form/content-form-switch";
import { GOAL_LIMITS, autoGoalLabel, type GoalPeriod } from "@/lib/goal-utils";
import { formatDuration, parseDuration } from "@/lib/format";
import {
  GoalError,
  type Goal,
  type GoalErrorField,
  type GoalManager,
} from "@/lib/managers/goal";
import { GoalItemSelect } from "./GoalItemSelect";
import { lookupName, type GoalLookups } from "./utils";

type GoalFormField = Exclude<GoalErrorField, "streakTargetDays">;

type FieldErrors = Partial<Record<GoalFormField, string>>;

const PERIODS: { value: GoalPeriod; label: string }[] = [
  { value: "primary", label: "PRIMARY" },
  { value: "daily", label: "DAILY" },
  { value: "weekly", label: "WEEKLY" },
  { value: "monthly", label: "MONTHLY" },
];

const FORM_FIELDS: GoalFormField[] = [
  "period",
  "targetSec",
  "name",
  "tagIds",
  "categoryIds",
  "bookIds",
];

function isFormField(field: GoalError["field"]): field is GoalFormField {
  return field !== undefined && FORM_FIELDS.includes(field as GoalFormField);
}

function sameIds(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }

  const set = new Set(a);

  return b.every((id) => set.has(id));
}

type GoalFormProps = {
  open: boolean;
  goal: Goal | null;
  primaryExists: boolean;
  manager: GoalManager;
  lookups: GoalLookups;
  onClose: () => void;
  onSaved: () => void;
};

const GoalForm = ({
  open,
  goal,
  primaryExists,
  manager,
  lookups,
  onClose,
  onSaved,
}: GoalFormProps) => {
  const [period, setPeriod] = useState<GoalPeriod>(
    goal?.period ?? (primaryExists ? "daily" : "primary"),
  );
  const [target, setTarget] = useState(
    goal ? formatDuration(goal.targetSec) : "",
  );
  const [name, setName] = useState(goal?.name ?? "");
  const [tagIds, setTagIds] = useState(goal?.tagIds ?? []);
  const [categoryIds, setCategoryIds] = useState(goal?.categoryIds ?? []);
  const [bookIds, setBookIds] = useState(goal?.bookIds ?? []);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const trimmedName = name.trim();
  const trimmedTarget = target.trim();
  const parsedTarget = trimmedTarget ? parseDuration(trimmedTarget) : null;
  const maxTargetSec = GOAL_LIMITS.maxTargetSec[period];
  const periodLocked = goal?.period === "primary";
  const primaryOptionDisabled =
    period !== "primary" && (goal !== null || primaryExists);

  const previewLabel = useMemo(() => {
    const previewTargetSec = parsedTarget ?? goal?.targetSec ?? 0;
    const itemNames = [
      ...tagIds.map((id) => lookupName(lookups.tags, lookups.status.tags, id)),
      ...categoryIds.map((id) =>
        lookupName(lookups.categories, lookups.status.categories, id),
      ),
      ...bookIds.map((id) =>
        lookupName(lookups.books, lookups.status.books, id),
      ),
    ];

    return autoGoalLabel({ period, targetSec: previewTargetSec }, itemNames);
  }, [parsedTarget, goal, period, tagIds, categoryIds, bookIds, lookups]);

  const dirty = useMemo(() => {
    if (!goal) {
      return true;
    }

    return (
      period !== goal.period ||
      parsedTarget !== goal.targetSec ||
      trimmedName !== (goal.name ?? "") ||
      !sameIds(tagIds, goal.tagIds) ||
      !sameIds(categoryIds, goal.categoryIds) ||
      !sameIds(bookIds, goal.bookIds)
    );
  }, [goal, period, parsedTarget, trimmedName, tagIds, categoryIds, bookIds]);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const clearFieldError = (field: GoalFormField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const submit = async () => {
    if (pending || (goal !== null && !dirty)) {
      return;
    }

    const nextErrors: FieldErrors = {};

    if (!trimmedTarget) {
      nextErrors.targetSec = "Target is required.";
    } else if (parsedTarget === null) {
      nextErrors.targetSec = "Enter a duration like 2h30m, 90m, 1.5h or 2:30.";
    } else if (parsedTarget < GOAL_LIMITS.minTargetSec) {
      nextErrors.targetSec = "Target must be at least 1 minute.";
    } else if (parsedTarget > maxTargetSec) {
      nextErrors.targetSec = `Target cannot exceed ${formatDuration(maxTargetSec)}.`;
    }

    if (trimmedName.length > GOAL_LIMITS.nameMax) {
      nextErrors.name = `Name cannot be longer than ${GOAL_LIMITS.nameMax} characters.`;
    }

    if (
      period !== "primary" &&
      tagIds.length === 0 &&
      categoryIds.length === 0 &&
      bookIds.length === 0
    ) {
      nextErrors.tagIds = "PICK AT LEAST ONE TAG, CATEGORY OR BOOK.";
    }

    setFieldErrors(nextErrors);
    setBanner(null);

    if (Object.keys(nextErrors).length > 0 || parsedTarget === null) {
      return;
    }

    setPending(true);

    try {
      const nameValue = trimmedName.length > 0 ? trimmedName : null;

      if (period === "primary") {
        await manager.setPrimaryGoal({
          targetSec: parsedTarget,
          name: nameValue,
        });
      } else if (goal) {
        await manager.updateGoal(goal.id, {
          period,
          targetSec: parsedTarget,
          name: nameValue,
          tagIds,
          categoryIds,
          bookIds,
        });
      } else {
        await manager.createGoal({
          period,
          targetSec: parsedTarget,
          ...(nameValue !== null ? { name: nameValue } : {}),
          tagIds,
          categoryIds,
          bookIds,
        });
      }

      onSaved();
    } catch (err) {
      if (err instanceof GoalError && isFormField(err.field)) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(
          err instanceof GoalError ? err.message : "Could not save this goal.",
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

  return (
    <ContentForm
      open={open}
      onClose={close}
      onSubmit={handleSubmit}
      onRetry={() => void submit()}
      title={goal ? "EDIT GOAL" : "NEW GOAL"}
      busy={pending}
      submitDisabled={goal !== null && !dirty}
      error={banner}
    >
      <ContentFormSegmented
        label="PERIOD"
        value={period}
        onChange={(value) => {
          setPeriod(value);
          clearFieldError("period");
        }}
        options={PERIODS.map((option) => ({
          ...option,
          disabled:
            periodLocked ||
            (option.value === "primary" && primaryOptionDisabled),
        }))}
        disabled={pending}
        error={fieldErrors.period}
      />

      <ContentFormDuration
        id="goal-target"
        label="TARGET"
        value={target}
        onChange={(value) => {
          setTarget(value);
          clearFieldError("targetSec");
        }}
        error={fieldErrors.targetSec}
        disabled={pending}
        ariaLabel="Target"
        labelRight={`MAX ${formatDuration(maxTargetSec)}`}
      />

      <ContentFormInput
        id="goal-name"
        label="NAME"
        value={name}
        onChange={(value) => {
          setName(value);
          clearFieldError("name");
        }}
        maxLength={GOAL_LIMITS.nameMax}
        disabled={pending}
        placeholder={previewLabel.toUpperCase()}
        error={fieldErrors.name}
      />

      {period === "primary" ? (
        <ContentFormHint>COUNTS ALL TRACKED TIME</ContentFormHint>
      ) : (
        <div className="flex flex-col gap-3">
          <ContentFormField error={fieldErrors.tagIds}>
            <GoalItemSelect
              label="tags"
              items={lookups.tags}
              status={lookups.status.tags}
              value={tagIds}
              onChange={(value) => {
                setTagIds(value);
                clearFieldError("tagIds");
              }}
              disabled={pending}
            />
          </ContentFormField>

          <ContentFormField error={fieldErrors.categoryIds}>
            <GoalItemSelect
              label="categories"
              items={lookups.categories}
              status={lookups.status.categories}
              value={categoryIds}
              onChange={(value) => {
                setCategoryIds(value);
                clearFieldError("categoryIds");
              }}
              disabled={pending}
            />
          </ContentFormField>

          <ContentFormField error={fieldErrors.bookIds}>
            <GoalItemSelect
              label="books"
              items={lookups.books}
              status={lookups.status.books}
              value={bookIds}
              onChange={(value) => {
                setBookIds(value);
                clearFieldError("bookIds");
              }}
              disabled={pending}
            />
          </ContentFormField>

          <ContentFormHint>
            MATCHES SESSIONS WITH ANY SELECTED ITEM OF A TYPE, AND ALL TYPES YOU
            FILL IN.
          </ContentFormHint>
        </div>
      )}
    </ContentForm>
  );
};

export default GoalForm;
