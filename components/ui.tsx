"use client";

import {
  Button,
  Dialog,
  DialogPanel,
  DialogTitle,
  Transition,
  TransitionChild,
} from "@headlessui/react";
import { cn } from "cn";
import { Fragment, type ReactNode } from "react";
import { KeybindScope } from "@/components/keybinds/scope";
import Shortcut from "@/components/shortcut";
import type { KeybindId } from "@/lib/keybinds/registry";

export const focusRing =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-foreground";

export const primaryButtonClassName = cn(
  "inline-flex min-h-11 cursor-pointer items-center gap-2 bg-zinc-800 px-2 py-1 leading-none text-zinc-100 uppercase hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0",
  focusRing,
);

export const quietButtonClassName = cn(
  "inline-flex min-h-11 cursor-pointer items-center px-2 py-1 text-foreground uppercase hover:bg-foreground hover:text-background md:min-h-0",
  focusRing,
);

export const inputClassName = cn(
  "min-h-11 w-full border border-foreground/20 bg-transparent p-2 text-base placeholder:text-foreground/40 focus:border-foreground/60 md:min-h-0",
  focusRing,
);

export const dialogFooterClassName =
  "sticky bottom-0 z-10 -mx-4 -mb-4 flex gap-1 border-t border-foreground/20 bg-background px-4 py-2 md:static md:mx-0 md:mb-0 md:flex-wrap md:justify-end md:border-0 md:bg-transparent md:p-0";

export const dialogButtonClassName = "flex-1 justify-center md:flex-none";

export const labelClassName =
  "text-xs tracking-wide text-foreground/60 uppercase";

export const fieldClassName = "flex flex-col gap-1";

export const FieldError = ({ children }: { children?: ReactNode }) => {
  return children ? (
    <p role="alert" className="text-xs text-red-600 dark:text-red-400">
      {children}
    </p>
  ) : null;
};

export const ErrorBanner = ({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) => {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border border-red-600/60 p-2 text-sm text-red-600 dark:border-red-400/60 dark:text-red-400"
    >
      <span>{message}</span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className={cn(
            "cursor-pointer border border-red-600/60 px-2 py-1 uppercase hover:bg-red-600 hover:text-background dark:border-red-400/60 dark:hover:bg-red-400",
            focusRing,
          )}
        >
          retry
        </button>
      ) : null}
    </div>
  );
};

export const LoadingText = () => (
  <p className="p-4 text-sm text-foreground/60 uppercase">loading...</p>
);

export const EmptyText = ({ children }: { children: ReactNode }) => (
  <p className="p-4 text-sm text-foreground/60 uppercase">{children}</p>
);

type ModalProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  closeLabel?: string;
  /** Pass `null` when the label already says ESC, to avoid a duplicate hint. */
  closeKeybind?: KeybindId | null;
};

export const Modal = ({
  open,
  title,
  onClose,
  children,
  className,
  closeLabel = "CLOSE",
  closeKeybind = "dialog.close",
}: ModalProps) => {
  return (
    <Transition show={open} as={Fragment}>
      <Dialog onClose={onClose} className="relative z-50">
        <TransitionChild
          as={Fragment}
          enter="duration-150 ease-out"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="duration-100 ease-in"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/70" aria-hidden="true" />
        </TransitionChild>
        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-2 md:p-4">
            <TransitionChild
              as={Fragment}
              enter="duration-150 ease-out"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="duration-100 ease-in"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <DialogPanel
                className={cn(
                  "max-h-[calc(100dvh-1rem)] w-full max-w-lg overflow-y-auto border border-foreground/30 bg-background p-4 text-foreground md:max-h-[calc(100dvh-2rem)]",
                  className,
                )}
              >
                <KeybindScope name="dialog">
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <DialogTitle className="text-sm uppercase">
                      {title}
                    </DialogTitle>
                    <Button
                      type="button"
                      onClick={onClose}
                      className={quietButtonClassName}
                      aria-label="Close dialog"
                    >
                      {closeLabel}
                      {closeKeybind ? <Shortcut id={closeKeybind} /> : null}
                    </Button>
                  </div>
                  {children}
                </KeybindScope>
              </DialogPanel>
            </TransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
};
