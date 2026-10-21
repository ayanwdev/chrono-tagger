"use client";

import {
  Field,
  Label,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
  Switch,
} from "@headlessui/react";
import { cn } from "cn";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import Down from "@/components/icons/down";
import KbdShortcut from "@/components/shortcut";
import type { Category } from "@/lib/managers/category";
import { TagError, type Tag, type TagManager } from "@/lib/managers/tag";
import ColorPicker from "./ColorPicker";
import {
  ErrorBanner,
  FieldError,
  Modal,
  dialogButtonClassName,
  dialogFooterClassName,
  fieldClassName,
  focusRing,
  inputClassName,
  labelClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "./ui";
import {
  errorMessage,
  formatMajorUnits,
  isHexColor,
  parseMajorUnits,
} from "./utils";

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
    { id: "", name: "NONE" },
    ...categories.map((category) => ({
      id: category.id,
      name: category.name,
    })),
  ];
  const selectedCategory =
    categoryOptions.find((option) => option.id === categoryId) ??
    categoryOptions[0];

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
    <Modal open={open} title={tag ? "Edit tag" : "New tag"} onClose={close}>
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
              <label htmlFor="tag-name" className={labelClassName}>
                name
              </label>
              <span className="text-xs text-foreground/60">
                {name.length}/32
              </span>
            </div>
            <input
              id="tag-name"
              type="text"
              value={name}
              maxLength={32}
              autoFocus
              disabled={pending}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError("name");
              }}
              placeholder="TAG NAME"
              aria-invalid={!!fieldErrors.name}
              className={inputClassName}
            />
            <FieldError>{fieldErrors.name}</FieldError>
          </div>

          <div className={fieldClassName}>
            <Listbox
              value={categoryId}
              onChange={(value) => {
                setCategoryId(value);
                clearFieldError("categoryId");
              }}
              disabled={pending}
            >
              <Label className={labelClassName}>category</Label>
              <ListboxButton
                aria-label="Category"
                className={cn(
                  "flex w-full cursor-pointer items-center justify-between gap-2 border border-foreground/20 bg-transparent p-2 uppercase",
                  focusRing,
                )}
              >
                <span className="truncate" title={selectedCategory.name}>
                  {selectedCategory.name}
                </span>
                <Down />
              </ListboxButton>
              <ListboxOptions
                anchor="bottom start"
                className="z-50 mt-1 max-h-60 min-w-48 overflow-auto border border-foreground/20 bg-background p-1"
              >
                {categoryOptions.map((option) => (
                  <ListboxOption
                    key={option.id || "none"}
                    value={option.id}
                    className={({ focus, selected }) =>
                      cn(
                        "cursor-pointer p-1 px-2 whitespace-nowrap uppercase",
                        focus && "bg-foreground text-background",
                        selected && !focus && "bg-foreground/10",
                      )
                    }
                  >
                    {option.name}
                  </ListboxOption>
                ))}
              </ListboxOptions>
            </Listbox>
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
            <FieldError>{fieldErrors.categoryId}</FieldError>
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

          <Field className="flex items-center justify-between gap-2">
            <Label className={labelClassName}>billable</Label>
            <Switch
              checked={billable}
              disabled={pending}
              onChange={(checked) => {
                setBillable(checked);
                clearFieldError("billable");
                clearFieldError("billingRate");
              }}
              className={({ checked }) =>
                cn(
                  "relative inline-flex h-6 w-12 cursor-pointer items-center border",
                  checked
                    ? "border-foreground bg-foreground"
                    : "border-foreground/40 bg-transparent",
                  pending && "cursor-not-allowed opacity-50",
                  focusRing,
                )
              }
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-4 w-4 transition-transform",
                  billable
                    ? "translate-x-7 bg-background"
                    : "translate-x-1 bg-foreground",
                )}
              />
            </Switch>
          </Field>

          {billable ? (
            <div className={fieldClassName}>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="tag-rate" className={labelClassName}>
                  rate per hour
                </label>
              </div>
              <div className="flex items-stretch gap-1">
                <input
                  id="tag-rate"
                  type="text"
                  inputMode="decimal"
                  value={rate}
                  disabled={pending}
                  onChange={(event) => {
                    setRate(event.target.value);
                    clearFieldError("billingRate");
                  }}
                  placeholder="12.50"
                  aria-invalid={!!fieldErrors.billingRate}
                  className={cn(inputClassName, "min-w-0 flex-1")}
                />
                <span className="flex items-center border border-foreground/20 px-2 text-xs text-foreground/60">
                  /H
                </span>
              </div>
              <FieldError>{fieldErrors.billingRate}</FieldError>
            </div>
          ) : null}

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

export default TagForm;
