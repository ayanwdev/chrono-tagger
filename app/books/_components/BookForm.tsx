"use client";

import { cn } from "cn";
import { useMemo, useState, type FormEvent, type KeyboardEvent } from "react";
import KbdShortcut from "@/components/shortcut";
import { BookError, type Book, type BookManager } from "@/lib/managers/book";
import ColorPicker from "../../tags/_components/ColorPicker";
import { isHexColor } from "../../tags/_components/utils";
import AuthorsInput from "./AuthorsInput";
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

const MAX_NAME = 64;

type BookField = "name" | "authors" | "color";
type FieldErrors = Partial<Record<BookField, string>>;

type BookFormProps = {
  open: boolean;
  book: Book | null;
  manager: BookManager;
  onClose: () => void;
  onSaved: () => void;
};

const BookForm = ({ open, book, manager, onClose, onSaved }: BookFormProps) => {
  const [name, setName] = useState(book?.name ?? "");
  const [authors, setAuthors] = useState<string[]>(book?.authors ?? [""]);
  const [color, setColor] = useState(book?.color ?? "");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const cleanAuthors = useMemo(
    () => authors.map((author) => author.trim()).filter(Boolean),
    [authors],
  );

  const dirty = useMemo(() => {
    if (!book) {
      return true;
    }

    return (
      name.trim() !== book.name ||
      cleanAuthors.length !== book.authors.length ||
      cleanAuthors.some((author, index) => author !== book.authors[index]) ||
      color.trim().toUpperCase() !== (book.color ?? "").toUpperCase()
    );
  }, [book, name, cleanAuthors, color]);

  const close = () => {
    if (!pending) {
      onClose();
    }
  };

  const clearFieldError = (field: BookField) => {
    setFieldErrors((current) => {
      if (current[field] === undefined) {
        return current;
      }

      return { ...current, [field]: undefined };
    });
  };

  const submit = async () => {
    if (pending || (book !== null && !dirty)) {
      return;
    }

    const trimmedName = name.trim();
    const nextErrors: FieldErrors = {};

    if (trimmedName.length < 1 || trimmedName.length > MAX_NAME) {
      nextErrors.name = `Name must be 1-${MAX_NAME} characters.`;
    }

    if (cleanAuthors.length < 1) {
      nextErrors.authors = "Add at least one author.";
    } else if (cleanAuthors.some((author) => author.length > 64)) {
      nextErrors.authors = "Each author must be 1-64 characters.";
    }

    const colorValue = color.trim();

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

      if (book) {
        await manager.updateBook(book.id, {
          name: trimmedName,
          authors: cleanAuthors,
          color: colorPayload,
        });
      } else {
        await manager.createBook({
          name: trimmedName,
          authors: cleanAuthors,
          ...(colorPayload ? { color: colorPayload } : {}),
        });
      }

      onSaved();
    } catch (err) {
      if (err instanceof BookError && err.field) {
        setFieldErrors({ [err.field]: err.message });
      } else {
        setBanner(
          err instanceof BookError ? err.message : "Could not save this book.",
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
    <Modal open={open} title={book ? "Edit book" : "New book"} onClose={close}>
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
              <label htmlFor="book-name" className={labelClassName}>
                name
              </label>
              <span className="text-xs text-foreground/60">
                {name.length}/{MAX_NAME}
              </span>
            </div>
            <input
              id="book-name"
              type="text"
              value={name}
              maxLength={MAX_NAME}
              autoFocus
              disabled={pending}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError("name");
              }}
              placeholder="BOOK NAME"
              aria-invalid={!!fieldErrors.name}
              className={inputClassName}
            />
            <FieldError>{fieldErrors.name}</FieldError>
          </div>

          <AuthorsInput
            authors={authors}
            onChange={(nextAuthors) => {
              setAuthors(nextAuthors);
              clearFieldError("authors");
            }}
            error={fieldErrors.authors}
            disabled={pending}
          />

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
              disabled={pending || (book !== null && !dirty)}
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

export default BookForm;
