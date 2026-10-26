"use client";

import { useEffect, useRef } from "react";
import { useTimerContext } from "@/components/timer-provider";
import { getElapsedSec } from "@/lib/managers/timer";
import { getTimerTitle } from "@/lib/timer-title";

const TICK_MS = 250;

const WORKER_SOURCE = `
let intervalId = null;
self.onmessage = (event) => {
  if (event.data === "start" && intervalId === null) {
    intervalId = setInterval(() => self.postMessage("tick"), ${TICK_MS});
  } else if (event.data === "stop" && intervalId !== null) {
    clearInterval(intervalId);
    intervalId = null;
  }
};
`;

export function TimerTitle() {
  const { status, activeTimer } = useTimerContext();
  const desiredTitle = useRef<string | null>(null);

  useEffect(() => {
    const apply = (title: string) => {
      desiredTitle.current = title;

      if (document.title !== title) {
        document.title = title;
      }
    };

    if (status !== "running" || !activeTimer) {
      apply(
        getTimerTitle(
          status,
          activeTimer ? getElapsedSec(activeTimer, Date.now()) : 0,
        ),
      );
      return;
    }

    const tick = () => {
      apply(getTimerTitle("running", getElapsedSec(activeTimer, Date.now())));
    };

    tick();

    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    let interval: number | null = null;

    try {
      workerUrl = URL.createObjectURL(
        new Blob([WORKER_SOURCE], { type: "text/javascript" }),
      );
      worker = new Worker(workerUrl);
      worker.onmessage = tick;
      worker.postMessage("start");
    } catch {
      if (worker) {
        worker.terminate();
        worker = null;
      }

      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
        workerUrl = null;
      }

      interval = window.setInterval(tick, TICK_MS);
    }

    return () => {
      if (worker) {
        worker.terminate();
      }

      if (workerUrl) {
        URL.revokeObjectURL(workerUrl);
      }

      if (interval !== null) {
        window.clearInterval(interval);
      }
    };
  }, [status, activeTimer]);

  useEffect(() => {
    if (status !== "running" && status !== "paused") {
      return;
    }

    const observer = new MutationObserver(() => {
      const title = desiredTitle.current;

      if (title !== null && document.title !== title) {
        document.title = title;
      }
    });

    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [status]);

  return null;
}
