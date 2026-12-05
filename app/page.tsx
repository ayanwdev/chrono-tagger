"use client";

import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import { useKeybind } from "@/components/keybinds/use-keybind";
import {
  Modal,
  dialogButtonClassName,
  dialogFooterClassName,
  focusRing,
  primaryButtonClassName,
  quietButtonClassName,
} from "@/components/ui";
import { Panel } from "@/components/panel";
import CtrlButton from "@/components/timer/button";
import { SelectionLine } from "@/components/timer/selection-line";
import { useSelectionNames } from "@/lib/hooks/use-selection-names";
import { useTimerContext } from "@/components/timer-provider";
import { MIN_COUNTED_SEC } from "@/lib/session-utils";

function formatSavedDuration(totalSec: number): string {
  const hours = Math.floor(totalSec / 3_600);
  const minutes = Math.floor((totalSec % 3_600) / 60);
  const seconds = totalSec % 60;
  const paddedMinutes = String(minutes).padStart(2, "0");
  const paddedSeconds = String(seconds).padStart(2, "0");

  return hours > 0
    ? `${hours}H ${paddedMinutes}M ${paddedSeconds}S`
    : `${minutes}M ${paddedSeconds}S`;
}

export default function Home() {
  const [panelOpen, setPanelOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const {
    status,
    elapsedSec,
    display,
    selection,
    setSelection,
    toggle,
    reset,
    discard,
    busy,
    lastResult,
    error,
    clearError,
  } = useTimerContext();
  const names = useSelectionNames(selection);

  const addContainerRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  const hasSelection =
    selection.tagIds.length > 0 ||
    selection.bookIds.length > 0 ||
    selection.projectIds.length > 0;

  useEffect(() => {
    const wasPanelOpen = wasOpen.current;
    wasOpen.current = panelOpen;

    if (wasPanelOpen && !panelOpen) {
      const timer = window.setTimeout(() => {
        if (summaryRef.current) {
          summaryRef.current.focus();
        } else {
          addContainerRef.current
            ?.querySelector<HTMLButtonElement>("button")
            ?.focus();
        }
      }, 150);

      return () => {
        window.clearTimeout(timer);
      };
    }
  }, [panelOpen, hasSelection]);

  const handleToggle = () => {
    if (busy || status === "loading") {
      return;
    }

    toggle();
  };

  const requestReset = () => {
    if (busy || status === "loading" || status === "idle") {
      return;
    }

    if (elapsedSec < MIN_COUNTED_SEC) {
      setResetOpen(true);
      return;
    }

    void reset();
  };

  useKeybind("timer.add", () => setPanelOpen(true));
  useKeybind("timer.toggle", handleToggle, {
    enabled: !busy && status !== "loading",
  });
  useKeybind("timer.reset", requestReset, {
    enabled: !busy && status !== "loading" && status !== "idle",
  });

  const startText =
    status === "running" ? "pause" : status === "paused" ? "resume" : "start";

  const statusText = (() => {
    if (error) {
      return error.code === "pause-limit"
        ? "PAUSE LIMIT REACHED. RESET TO SAVE."
        : error.message;
    }

    if (status === "paused") {
      return "PAUSED";
    }

    if (lastResult) {
      if (lastResult.truncated) {
        return "SAVED 24H 00M (CAPPED AT 24H)";
      }

      return lastResult.counted
        ? `SAVED ${formatSavedDuration(lastResult.durationSec)}`
        : "UNDER 1M, SAVED BUT NOT COUNTED";
    }

    return "";
  })();

  return (
    <main className="flex h-screen flex-col items-center justify-center">
      <div className="flex h-20 w-full items-center justify-center">
        {status === "loading" ? null : hasSelection ? (
          <button
            ref={summaryRef}
            type="button"
            onClick={() => setPanelOpen(true)}
            aria-label="Edit selection"
            className={cn(
              "flex min-h-11 w-full max-w-[min(90vw,32rem)] cursor-pointer flex-col items-center justify-center gap-0.5 px-2 text-center text-sm uppercase",
              focusRing,
            )}
          >
            {names.projects.length > 0 ? (
              <SelectionLine label="projects" items={names.projects} />
            ) : null}
            {names.tags.length > 0 ? (
              <SelectionLine label="tags" items={names.tags} />
            ) : null}
            {names.books.length > 0 ? (
              <SelectionLine label="books" items={names.books} />
            ) : null}
          </button>
        ) : (
          <div ref={addContainerRef}>
            <CtrlButton
              text="add"
              keybind="timer.add"
              action={() => setPanelOpen(true)}
            />
          </div>
        )}
      </div>

      <Panel
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        value={selection}
        onChange={setSelection}
      />

      <h1 className="py-20 text-center font-mono text-6xl md:text-8xl">
        {display}
      </h1>

      <div className="flex gap-2">
        <CtrlButton
          text={startText}
          keybind="timer.toggle"
          action={handleToggle}
          disabled={busy || status === "loading"}
        />
        <CtrlButton
          text="reset"
          keybind="timer.reset"
          action={requestReset}
          disabled={busy || status === "loading" || status === "idle"}
        />
      </div>

      <div
        role="status"
        aria-live="polite"
        className="mt-2 flex h-8 items-center justify-center gap-2 text-xs uppercase"
      >
        <span>{statusText}</span>
        {error ? (
          <button
            type="button"
            onClick={clearError}
            className={cn(
              "cursor-pointer underline decoration-1 underline-offset-2 hover:no-underline",
              focusRing,
            )}
          >
            dismiss
          </button>
        ) : null}
      </div>

      <Modal
        open={resetOpen}
        title="Save session"
        onClose={() => {
          if (!busy) {
            setResetOpen(false);
          }
        }}
        closeLabel="CLOSE"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-foreground/60 uppercase">
            UNDER 1M. THIS SESSION WILL BE SAVED BUT NOT COUNTED.
          </p>
          <div className={dialogFooterClassName}>
            <button
              type="button"
              onClick={() => setResetOpen(false)}
              className={cn(quietButtonClassName, dialogButtonClassName)}
            >
              cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setResetOpen(false);
                void discard();
              }}
              className={cn(quietButtonClassName, dialogButtonClassName)}
            >
              discard
            </button>
            <button
              type="button"
              onClick={() => {
                setResetOpen(false);
                void reset();
              }}
              className={cn(primaryButtonClassName, dialogButtonClassName)}
            >
              save
            </button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
