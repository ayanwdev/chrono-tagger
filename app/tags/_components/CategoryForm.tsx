"use client";

import { cn } from "cn";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import KbdShortcut from "@/components/shortcut";
import {
  CategoryError,
  type Category,
  type CategoryManager,
} from "@/lib/managers/category";
import ColorPicker from "./ColorPicker";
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
} from "./ui";
import { COLOR_PRESETS, errorMessage, isHexColor } from "./utils";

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
      title={category ? "Edit category" : "New category"}
      onClose={close}
    >
      <div className="flex flex-col gap-4">
        {banner ? (
          <ErrorBanner message={banner} onRetry={() => void submit()} />
        ) : null}
        <form
          onSubmit={handleSubmit}
          onKeyDown={handleKeyDown}
          className="flex flex-col gap-4"
        >
          <div className={fieldClassName}>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="category-name" className={labelClassName}>
                name
              </label>
              <span className="text-xs text-foreground/60">
                {name.length}/32
              </span>
            </div>
            <input
              id="category-name"
              type="text"
              value={name}
              maxLength={32}
              autoFocus
              disabled={pending}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError("name");
              }}
              placeholder="CATEGORY NAME"
              aria-invalid={!!fieldErrors.name}
              className={inputClassName}
            />
            <FieldError>{fieldErrors.name}</FieldError>
          </div>

          <div className={fieldClassName}>
            <span className={labelClassName}>color</span>
            <ColorPicker
              value={color}
              onChange={(value) => {
                setColor(value);
                clearFieldError("color");
              }}
              required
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
              disabled={pending}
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

export default CategoryForm;
