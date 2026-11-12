"use client";

import { useRef, type ReactNode, type SubmitEvent } from "react";
import { ErrorBanner, Modal } from "@/app/tags/_components/ui";
import { useShortcuts } from "@/components/shortcut";
import { ContentFormFooter } from "./content-form-footer";

type ContentFormProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void | Promise<void>;
  onRetry?: () => void;
  title: string;
  submitLabel?: string;
  submitShortcut?: string;
  cancelLabel?: string;
  cancelShortcut?: string;
  busy?: boolean;
  submitDisabled?: boolean;
  error?: string | null;
  children: ReactNode;
  headerMeta?: ReactNode;
};

export const ContentForm = ({
  open,
  onClose,
  onSubmit,
  onRetry,
  title,
  submitLabel = "SAVE",
  submitShortcut = "CTRL+ENTER",
  cancelLabel = "CANCEL",
  cancelShortcut = "ESC",
  busy,
  submitDisabled,
  error,
  children,
  headerMeta,
}: ContentFormProps) => {
  const formRef = useRef<HTMLFormElement>(null);

  useShortcuts(
    {
      "ctrl+enter": () => formRef.current?.requestSubmit(),
      "meta+enter": () => formRef.current?.requestSubmit(),
    },
    { enabled: open },
  );

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onSubmit(event);
  };

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      closeLabel="CLOSE"
      closeShortcut={cancelShortcut}
    >
      <div className="flex flex-col gap-4">
        {headerMeta ? (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/60 uppercase">
            {headerMeta}
          </div>
        ) : null}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex min-w-0 flex-col gap-4"
        >
          {children}
          {error ? <ErrorBanner message={error} onRetry={onRetry} /> : null}
          <ContentFormFooter
            cancelLabel={cancelLabel}
            cancelShortcut={cancelShortcut}
            submitLabel={submitLabel}
            submitShortcut={submitShortcut}
            onCancel={onClose}
            busy={busy}
            submitDisabled={submitDisabled}
          />
        </form>
      </div>
    </Modal>
  );
};
