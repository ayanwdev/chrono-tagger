"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useTimer } from "@/lib/hooks/use-timer";

type TimerValue = ReturnType<typeof useTimer>;

const TimerContext = createContext<TimerValue | null>(null);

export function TimerProvider({ children }: { children: ReactNode }) {
  const value = useTimer();

  return (
    <TimerContext.Provider value={value}>{children}</TimerContext.Provider>
  );
}

export function useTimerContext(): TimerValue {
  const context = useContext(TimerContext);

  if (!context) {
    throw new Error("useTimerContext must be used within a TimerProvider");
  }

  return context;
}
