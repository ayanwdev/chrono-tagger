"use client";

import { cn } from "cn";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import KbdShortcut from "@/components/shortcut";
import {
  FieldError,
  inputClassName,
  labelClassName,
  primaryButtonClassName,
  quietButtonClassName,
} from "../../tags/_components/ui";

const MAX_AUTHORS = 10;

type AuthorsInputProps = {
  authors: string[];
  onChange: (authors: string[]) => void;
  error?: string;
  disabled?: boolean;
};

const AuthorsInput = ({
  authors,
  onChange,
  error,
  disabled,
}: AuthorsInputProps) => {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const pendingFocus = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const filledCount = authors.filter((author) => author.trim()).length;
  const atLimit = authors.length >= MAX_AUTHORS;

  const seen = new Set<string>();
  const hasDuplicates = authors.some((author) => {
    const key = author.trim().toLowerCase();

    if (!key) {
      return false;
    }

    if (seen.has(key)) {
      return true;
    }

    seen.add(key);
    return false;
  });

  useEffect(() => {
    if (pendingFocus.current === null) {
      return;
    }

    const index = pendingFocus.current;
    pendingFocus.current = null;
    inputRefs.current[index]?.focus();
  }, [authors]);

  const updateAuthor = (index: number, value: string) => {
    onChange(
      authors.map((author, position) => (position === index ? value : author)),
    );
  };

  const addAuthor = (afterIndex: number) => {
    if (atLimit) {
      setAnnouncement(`Maximum of ${MAX_AUTHORS} authors reached.`);
      return;
    }

    const next = [...authors];
    next.splice(afterIndex + 1, 0, "");
    pendingFocus.current = afterIndex + 1;
    onChange(next);
    setAnnouncement(`Author row added. ${next.length} of ${MAX_AUTHORS} rows.`);
  };

  const removeAuthor = (index: number) => {
    if (authors.length <= 1) {
      return;
    }

    const next = authors.filter((_, position) => position !== index);
    pendingFocus.current = Math.max(0, index - 1);
    onChange(next);
    setAnnouncement(
      `Author row removed. ${next.length} of ${MAX_AUTHORS} rows.`,
    );
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
  ) => {
    if (event.key === "Backspace" && authors[index] === "" && !event.repeat) {
      if (authors.length > 1) {
        event.preventDefault();
        removeAuthor(index);
      }

      return;
    }

    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      addAuthor(index);
    }
  };

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="sr-only">Authors</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={labelClassName}>
          authors {filledCount}/{MAX_AUTHORS}
        </span>
        <button
          type="button"
          onClick={() => addAuthor(authors.length - 1)}
          disabled={disabled || atLimit}
          className={primaryButtonClassName}
        >
          {atLimit ? (
            "10/10"
          ) : (
            <>
              add author <KbdShortcut text="enter" />
            </>
          )}
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {authors.map((author, index) => (
          <div key={index} className="flex items-center gap-1">
            <input
              ref={(element) => {
                inputRefs.current[index] = element;
              }}
              type="text"
              value={author}
              maxLength={64}
              disabled={disabled}
              onChange={(event) => updateAuthor(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              placeholder={`AUTHOR ${index + 1}`}
              aria-label={`Author ${index + 1}`}
              className={cn(inputClassName, "min-w-0 flex-1")}
            />
            {authors.length > 1 ? (
              <button
                type="button"
                onClick={() => removeAuthor(index)}
                disabled={disabled}
                aria-label={`Remove author ${index + 1}`}
                className={cn(quietButtonClassName, "shrink-0")}
              >
                remove
              </button>
            ) : null}
          </div>
        ))}
      </div>

      {hasDuplicates ? (
        <p role="status" className="text-xs text-foreground/60 uppercase">
          duplicate author will be merged
        </p>
      ) : null}
      <FieldError>{error}</FieldError>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </fieldset>
  );
};

export default AuthorsInput;
