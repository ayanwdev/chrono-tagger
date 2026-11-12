"use client";

import { useMemo, useState, type SubmitEvent } from "react";
import { ContentForm } from "@/components/content/content-form/content-form";
import { ContentFormColorPicker } from "@/components/content/content-form/content-form-color-picker";
import { ContentFormInput } from "@/components/content/content-form/content-form-input";
import { BookError, type Book, type BookManager } from "@/lib/managers/book";
import { isHexColor } from "../../tags/_components/utils";
import AuthorsInput from "./AuthorsInput";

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
      title={book ? "EDIT BOOK" : "NEW BOOK"}
      busy={pending}
      submitDisabled={book !== null && !dirty}
      error={banner}
    >
      <ContentFormInput
        id="book-name"
        label="NAME"
        value={name}
        onChange={(value) => {
          setName(value);
          clearFieldError("name");
        }}
        maxLength={MAX_NAME}
        autoFocus
        disabled={pending}
        placeholder="BOOK NAME"
        error={fieldErrors.name}
      />

      <AuthorsInput
        authors={authors}
        onChange={(nextAuthors) => {
          setAuthors(nextAuthors);
          clearFieldError("authors");
        }}
        error={fieldErrors.authors}
        disabled={pending}
      />

      <ContentFormColorPicker
        label="COLOR"
        value={color || undefined}
        onChange={(value) => {
          setColor(value ?? "");
          clearFieldError("color");
        }}
        error={fieldErrors.color}
      />
    </ContentForm>
  );
};

export default BookForm;
