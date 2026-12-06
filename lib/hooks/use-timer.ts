"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth-provider";
import { formatClock } from "@/lib/format";
import { useProfileTimezone } from "@/components/panel-data";
import {
  TimerError,
  createTimerManager,
  getElapsedSec,
  type ActiveTimer,
  type StopResult,
  type TimerSelection,
} from "@/lib/managers/timer";

const EMPTY_SELECTION: TimerSelection = {
  tagIds: [],
  bookIds: [],
  projectIds: [],
};

type TimerUiStatus = "loading" | "idle" | "running" | "paused";

function toTimerError(err: unknown): TimerError {
  if (err instanceof TimerError) {
    return err;
  }

  return new TimerError("unknown", "Something went wrong. Please try again.");
}

// The provider owns the single timer instance; read it via useTimerContext().
export function useTimer() {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { timezone } = useProfileTimezone(uid, true);

  const manager = useMemo(() => {
    if (!uid || !timezone) {
      return null;
    }

    try {
      return createTimerManager(uid, timezone);
    } catch {
      return null;
    }
  }, [uid, timezone]);

  const [timer, setTimer] = useState<ActiveTimer | null | undefined>(undefined);
  const [localSelection, setLocalSelection] =
    useState<TimerSelection>(EMPTY_SELECTION);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<StopResult | null>(null);
  const [error, setError] = useState<TimerError | null>(null);

  const writes = useRef(0);
  const selectionQueue = useRef<Promise<void>>(Promise.resolve());
  const resultTimeout = useRef<number | null>(null);

  const handleError = useCallback((err: unknown) => {
    setError(toTimerError(err));
  }, []);

  useEffect(() => {
    if (!manager) {
      return;
    }

    return manager.subscribe((next) => {
      setTimer(next);

      if (next) {
        setLocalSelection(next.selection);
        setElapsedSec(getElapsedSec(next, Date.now()));
      } else {
        setElapsedSec(0);
      }
    }, handleError);
  }, [manager, handleError]);

  useEffect(() => {
    if (!timer) {
      return;
    }

    const update = () => {
      const next = getElapsedSec(timer, Date.now());
      setElapsedSec((current) => (current === next ? current : next));
    };

    update();

    if (timer.pausedAt) {
      return;
    }

    const interval = window.setInterval(update, 250);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        update();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [timer]);

  useEffect(() => {
    return () => {
      if (resultTimeout.current !== null) {
        window.clearTimeout(resultTimeout.current);
      }
    };
  }, []);

  const showResult = useCallback((result: StopResult | null) => {
    if (resultTimeout.current !== null) {
      window.clearTimeout(resultTimeout.current);
    }

    setLastResult(result);

    if (result) {
      resultTimeout.current = window.setTimeout(() => {
        setLastResult(null);
        resultTimeout.current = null;
      }, 5000);
    }
  }, []);

  const runAction = useCallback(
    async (task: () => Promise<void>) => {
      if (writes.current > 0) {
        return;
      }

      writes.current += 1;
      setBusy(true);
      setError(null);

      try {
        await task();
      } catch (err) {
        handleError(err);
      } finally {
        writes.current = Math.max(0, writes.current - 1);
        setBusy(writes.current === 0 ? false : true);
      }
    },
    [handleError],
  );

  const setSelection = useCallback(
    (next: TimerSelection) => {
      if (!manager || timer === null || timer === undefined) {
        setLocalSelection(next);
        return;
      }

      writes.current += 1;
      setBusy(true);
      setError(null);

      selectionQueue.current = selectionQueue.current
        .catch(() => undefined)
        .then(async () => {
          try {
            await manager.updateSelection(next);
          } catch (err) {
            handleError(err);
          } finally {
            writes.current = Math.max(0, writes.current - 1);
            setBusy(writes.current === 0 ? false : true);
          }
        });
    },
    [manager, timer, handleError],
  );

  const toggle = useCallback(() => {
    if (!manager || timer === undefined || writes.current > 0) {
      return;
    }

    if (timer === null) {
      void runAction(() => manager.start(localSelection));
      return;
    }

    if (timer.pausedAt) {
      void runAction(() => manager.resume());
      return;
    }

    void runAction(() => manager.pause());
  }, [manager, timer, localSelection, runAction]);

  const reset = useCallback(async () => {
    if (!manager || timer === null || timer === undefined) {
      return;
    }

    await runAction(async () => {
      const result = await manager.stop();
      showResult(result);
    });
  }, [manager, timer, runAction, showResult]);

  const discard = useCallback(async () => {
    if (!manager || timer === null || timer === undefined) {
      return;
    }

    await runAction(() => manager.discard());
  }, [manager, timer, runAction]);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const status: TimerUiStatus =
    timer === undefined
      ? "loading"
      : timer === null
        ? "idle"
        : timer.pausedAt
          ? "paused"
          : "running";

  return {
    status,
    activeTimer: timer ?? null,
    elapsedSec: timer ? elapsedSec : 0,
    display:
      timer === undefined ? "--:--:--" : formatClock(timer ? elapsedSec : 0),
    selection: timer ? timer.selection : localSelection,
    setSelection,
    toggle,
    reset,
    discard,
    busy,
    lastResult,
    error,
    clearError,
  };
}
