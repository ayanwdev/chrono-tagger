"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { useGoalProgress } from "@/lib/hooks/use-goal-progress";

type GoalProgressValue = ReturnType<typeof useGoalProgress>;

const GoalProgressContext = createContext<GoalProgressValue | null>(null);

const APP_ROUTES = [
  "/",
  "/tags",
  "/books",
  "/projects",
  "/goals",
  "/stats",
  "/profile",
];

const EMPTY_GOAL_PROGRESS: GoalProgressValue = {
  status: "loading",
  goals: [],
  primary: null,
  error: null,
  retry: () => {},
};

export function isAppRoutePath(pathname: string): boolean {
  return APP_ROUTES.some((route) =>
    route === "/"
      ? pathname === "/"
      : pathname === route || pathname.startsWith(`${route}/`),
  );
}

function LiveGoalProgressProvider({ children }: { children: ReactNode }) {
  const value = useGoalProgress();

  return (
    <GoalProgressContext.Provider value={value}>
      {children}
    </GoalProgressContext.Provider>
  );
}

export function GoalProgressProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  if (!isAppRoutePath(pathname)) {
    return (
      <GoalProgressContext.Provider value={EMPTY_GOAL_PROGRESS}>
        {children}
      </GoalProgressContext.Provider>
    );
  }

  return <LiveGoalProgressProvider>{children}</LiveGoalProgressProvider>;
}

export function useGoals(): GoalProgressValue {
  const context = useContext(GoalProgressContext);

  if (!context) {
    throw new Error("useGoals must be used within a GoalProgressProvider");
  }

  return context;
}
