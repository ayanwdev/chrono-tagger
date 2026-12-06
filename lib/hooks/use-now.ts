"use client";

import { useEffect, useState } from "react";
import {
  addDaysToKey,
  startOfZonedDayKey,
  zonedDayKey,
} from "@/lib/goal-utils";

/**
 * A `Date` that refreshes just after the next local midnight and whenever the
 * tab becomes visible again, so day-derived values roll over without a reload.
 */
export function useNow(timezone: string | null): Date {
  const [now, setNow] = useState(() => new Date(0));

  useEffect(() => {
    if (timezone === null) {
      return;
    }

    let timer: number | null = null;

    const update = () => {
      setNow(new Date());
    };

    const schedule = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }

      const todayKey = zonedDayKey(new Date(), timezone);
      const end = startOfZonedDayKey(addDaysToKey(todayKey, 1), timezone);
      const delay = Math.max(1000, end.getTime() - Date.now() + 1000);

      timer = window.setTimeout(() => {
        update();
        schedule();
      }, delay);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        update();
      }
    };

    update();
    schedule();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }

      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [timezone]);

  return now;
}
