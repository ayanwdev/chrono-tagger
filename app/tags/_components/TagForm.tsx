"use client";

import { cn } from "cn";
import { useState, type SubmitEvent } from "react";
import { ContentForm } from "@/components/content/content-form/content-form";
import { ContentFormColorPicker } from "@/components/content/content-form/content-form-color-picker";
import { ContentFormInput } from "@/components/content/content-form/content-form-input";
import { ContentFormSelect } from "@/components/content/content-form/content-form-select";
import { ContentFormSwitch } from "@/components/content/content-form/content-form-switch";
import type { Category } from "@/lib/managers/category";
import { TagError, type Tag, type TagManager } from "@/lib/managers/tag";
import { focusRing } from "@/components/ui";
import {
  errorMessage,
  formatMajorUnits,
  isHexColor,
  parseMajorUnits,
} from "@/components/utils";

type TagField = "name" | "categoryId" | "color" | "billable" | "billingRate";
type FieldErrors = Partial<Record<TagField, string>>;

type TagFormProps = {
  open: boolean;
  tag: Tag | null;
  categories: Category[];
  manager: TagManager;
  onClose: () => void;
  onSaved: () => void;
  onCreateCategory: () => void;
};

const TagForm = ({
  open,
  tag,
  categories,
  manager,
  onClose,
  onSaved,
  onCreateCategory,
}: TagFormProps) => {
  const [name, setName] = useState(tag?.name ?? "");
  const [categoryId, setCategoryId] = useState(() =>
    tag?.categoryId && categories.some((item) => item.id === tag.categoryId)
      ? tag.categoryId
      : "",
  );
  const [color, setColor] = useState(tag?.color ?? "");
  const [billable, setBillable] = useState(tag?.billable ?? false);
  const [rate, setRate] = useState(() =>
    tag?.billable && typeof tag.billingRate === "number"
      ? formatMajorUnits(tag.billingRate)
      : "",
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const clearFieldError = (field: TagField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const categoryOptions = [
    { value: "", label: "NONE" },
    ...categories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

  const submit = async () => {
    if (pending) {
      return;
    }

    const trimmedName = name.trim();
    const nextErrors: FieldErrors = {};

    if (trimmedName.length < 1 || trimmedName.length > 32) {
      nextErrors.name = "Name must be 1-32 characters.";
    }

    const colorValue = color.trim();

    if (colorValue && !isHexColor(colorValue)) {
      nextErrors.color = "Color must be a hex value like #RRGGBB.";
    }

    const rateMinor = billable ? parseMajorUnits(rate) : null;

    if (billable && rateMinor === null) {
      nextErrors.billingRate = "Enter a valid rate, for example 12.50.";
    }

    setFieldErrors(nextErrors);
    setBanner(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setPending(true);

    try {
      const colorPayload = colorValue ? colorValue.toUpperCase() : null;

      if (tag) {
        await manager.updateTag(tag.id, {
          name: trimmedName,
          categoryId: categoryId || null,
          color: colorPayload,
          billable,
          ...(billable && rateMinor !== null ? { billingRate: rateMinor } : {}),
        });
      } else {
        await manager.createTag({
          name: trimmedName,
          ...(categoryId ? { categoryId } : {}),
          ...(colorPayload ? { color: colorPayload } : {}),
          billable,
          ...(billable && rateMinor !== null ? { billingRate: rateMinor } : {}),
        });
      }

      onSaved();
    } catch (err) {
      if (err instanceof TagError && err.field) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(errorMessage(err, "Could not save this tag."));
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
      title={tag ? "EDIT TAG" : "NEW TAG"}
      busy={pending}
      error={banner}
    >
      <ContentFormInput
        id="tag-name"
        label="NAME"
        value={name}
        onChange={(value) => {
          setName(value);
          clearFieldError("name");
        }}
        maxLength={32}
        autoFocus
        disabled={pending}
        placeholder="TAG NAME"
        error={fieldErrors.name}
      />

      <div className="flex flex-col gap-1">
        <ContentFormSelect
          label="CATEGORY"
          value={categoryId}
          options={categoryOptions}
          disabled={pending}
          error={fieldErrors.categoryId}
          onChange={(value) => {
            setCategoryId(value);
            clearFieldError("categoryId");
          }}
        />
        {categories.length === 0 ? (
          <button
            type="button"
            onClick={onCreateCategory}
            className={cn(
              "self-start text-xs text-foreground/60 uppercase underline hover:text-foreground",
              focusRing,
            )}
          >
            create category
          </button>
        ) : null}
      </div>

      <ContentFormColorPicker
        label="COLOR"
        value={color || undefined}
        onChange={(value) => {
          setColor(value ?? "");
          clearFieldError("color");
        }}
        error={fieldErrors.color}
      />

      <ContentFormSwitch
        label="BILLABLE"
        checked={billable}
        disabled={pending}
        onChange={(checked) => {
          setBillable(checked);
          clearFieldError("billable");
          clearFieldError("billingRate");
        }}
      />

      {billable ? (
        <ContentFormInput
          id="tag-rate"
          label="RATE PER HOUR"
          value={rate}
          onChange={(value) => {
            setRate(value);
            clearFieldError("billingRate");
          }}
          maxLength={16}
          showCharLimit={false}
          disabled={pending}
          placeholder="12.50"
          inputMode="decimal"
          suffix="/H"
          error={fieldErrors.billingRate}
        />
      ) : null}
    </ContentForm>
  );
};

export default TagForm;
