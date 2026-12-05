"use client";

import { useState, type SubmitEvent } from "react";
import { ContentForm } from "@/components/content/content-form/content-form";
import { ContentFormColorPicker } from "@/components/content/content-form/content-form-color-picker";
import { ContentFormInput } from "@/components/content/content-form/content-form-input";
import {
  CategoryError,
  type Category,
  type CategoryManager,
} from "@/lib/managers/category";
import { COLOR_PRESETS, errorMessage, isHexColor } from "@/components/utils";

type CategoryField = "name" | "color";
type FieldErrors = Partial<Record<CategoryField, string>>;

type CategoryFormProps = {
  open: boolean;
  category: Category | null;
  manager: CategoryManager;
  onClose: () => void;
  onSaved: () => void;
};

const CategoryForm = ({
  open,
  category,
  manager,
  onClose,
  onSaved,
}: CategoryFormProps) => {
  const [name, setName] = useState(category?.name ?? "");
  const [color, setColor] = useState<string>(
    category?.color ?? COLOR_PRESETS[0],
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const clearFieldError = (field: CategoryField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const submit = async () => {
    if (pending) {
      return;
    }

    const trimmedName = name.trim();
    const colorValue = color.trim();
    const nextErrors: FieldErrors = {};

    if (trimmedName.length < 1 || trimmedName.length > 32) {
      nextErrors.name = "Name must be 1-32 characters.";
    }

    if (!isHexColor(colorValue)) {
      nextErrors.color = "Choose a color or enter a hex value like #RRGGBB.";
    }

    setFieldErrors(nextErrors);
    setBanner(null);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setPending(true);

    try {
      if (category) {
        await manager.updateCategory(category.id, {
          name: trimmedName,
          color: colorValue.toUpperCase(),
        });
      } else {
        await manager.createCategory({
          name: trimmedName,
          color: colorValue.toUpperCase(),
        });
      }

      onSaved();
    } catch (err) {
      if (err instanceof CategoryError && err.field) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(errorMessage(err, "Could not save this category."));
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
      title={category ? "EDIT CATEGORY" : "NEW CATEGORY"}
      busy={pending}
      error={banner}
    >
      <ContentFormInput
        id="category-name"
        label="NAME"
        value={name}
        onChange={(value) => {
          setName(value);
          clearFieldError("name");
        }}
        maxLength={32}
        autoFocus
        disabled={pending}
        placeholder="CATEGORY NAME"
        error={fieldErrors.name}
      />

      <ContentFormColorPicker
        label="COLOR"
        value={color || undefined}
        onChange={(value) => {
          setColor(value ?? "");
          clearFieldError("color");
        }}
        error={fieldErrors.color}
        required
      />
    </ContentForm>
  );
};

export default CategoryForm;
