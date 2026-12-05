"use client";

import {
  useRef,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
} from "react";
import { useKeybind } from "@/components/keybinds/use-keybind";
import { ErrorBanner, Modal } from "@/components/ui";
import { ContentFormFooter } from "./content-form-footer";

type ContentFormProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void | Promise<void>;
  onRetry?: () => void;
  title: string;
  submitLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  submitDisabled?: boolean;
  error?: string | null;
  children: ReactNode;
  headerMeta?: ReactNode;
};

type ContentFormKeybindsProps = {
  formRef: RefObject<HTMLFormElement | null>;
};

const ContentFormKeybinds = ({ formRef }: ContentFormKeybindsProps) => {
  useKeybind("dialog.save", () => formRef.current?.requestSubmit());
  useKeybind("dialog.save-meta", () => formRef.current?.requestSubmit());

  return null;
};

export const ContentForm = ({
  open,
  onClose,
  onSubmit,
  onRetry,
  title,
  submitLabel = "SAVE",
  cancelLabel = "CANCEL",
  busy,
  submitDisabled,
  error,
  children,
  headerMeta,
}: ContentFormProps) => {
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    void onSubmit(event);
  };

  return (
    <Modal open={open} title={title} onClose={onClose} closeLabel="CLOSE">
      <ContentFormKeybinds formRef={formRef} />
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
            submitLabel={submitLabel}
            onCancel={onClose}
            busy={busy}
            submitDisabled={submitDisabled}
          />
        </form>
      </div>
    </Modal>
  );
};
