---
target:
  - lib/day-utils.ts (new, pure)
  - lib/streak-utils.ts (new, pure)
  - lib/managers/streak.ts (new)
  - lib/managers/session.ts (day field, timezone, day-total maintenance)
  - lib/managers/timer.ts (timezone argument only)
  - lib/hooks/use-now.ts (new, extracted)
  - lib/hooks/use-streak.ts (new)
  - components/streak-provider.tsx (new)
  - lib/goal-utils.ts, lib/managers/goal.ts, lib/hooks/use-goal-progress.ts (remove old streak code)
  - components/daily-goal.tsx (streak span)
  - app/goals/page.tsx and app/goals/_components/ (streak panel and settings dialog)
  - app/layout.tsx (mount the provider)
  - firestore.rules
depends-on:
  - the session manager, goal manager, goals page, timer provider and daily footer prompts (already implemented)
---

# Streak manager

Track a daily streak: consecutive days on which the user logged at least a **customisable minimum** of counted time, with **rest days** that never break it and a persistent **best streak** record. The current streak is **always derived**, never stored, so it cannot go stale. What is stored is cheap per-day totals plus the user's streak settings.

If a file this prompt depends on does not exist, stop and report. Do not recreate it.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `lib/managers/session.ts`, `lib/managers/timer.ts`, `lib/session-utils.ts`, `lib/goal-utils.ts`, `lib/managers/goal.ts`, `lib/hooks/use-goal-progress.ts`, `components/goal-progress-provider.tsx`, `components/timer-provider.tsx`, `components/daily-goal.tsx`, `app/goals/`, `app/layout.tsx`, `lib/firebase.ts` (report whether offline persistence is enabled), `firestore.rules` and `firestore.indexes.json`.
3. Find every call of `createSessionManager` and `createTimerManager` (`rg`). Their signatures change below.
4. List what you will change before changing it.

## Model audit (changes to earlier models and prompts)

Fix every one of these, or the old and new designs will contradict each other:

1. **`goals/primary.streakTargetDays` is removed.** The streak goal in days now lives in `state/streak.targetDays`, so there is one source. Remove it from the goal model, `PrimaryGoalInput`, `setPrimaryGoal`, the goal rules (`hasOnly` list and its range check), and any UI.
2. **Delete the old streak code from the goals work:** `computeStreak`, `dailyTotals`, `STREAK_LOOKBACK_DAYS`, the 90-day history query, and the `streak` option and streak return fields of `useGoalProgress`. Keep `zonedDayKey`, `addDaysToKey` and the rest of `goal-utils`. Remove the old `// TODO(streak manager)` from the footer.
3. **The streak threshold is no longer the daily goal target.** It is `minSec` in `state/streak`. The daily goal and the streak minimum are independent.
4. **`days.targetSec` (earlier draft) becomes `requiredSec`,** a snapshot of `minSec`, not of the goal target.
5. **Lookback is 400 days, not 90.** `targetDays` goes up to 365 and a best record can exceed 90.
6. **No `abs(delta) <= 86400` rule on `days`.** The repair function writes absolute totals.
7. **`sessions` gain a required `day` field,** and the session rules must accept it.
8. **`createSessionManager(uid, timezone)` and `createTimerManager(uid, timezone)`** now take the user's timezone, because the session manager computes `day`.
9. **`users/{uid}/state/` now holds two docs** (`activeTimer`, `streak`). The rules must match each doc explicitly, with no `state/{doc}` wildcard.
10. **Rest weekdays reuse the profile's `WeekStart` codes** (`"mon"` to `"sun"`), the same type as `weekStart`.

## Final models

```txt
users/{uid}/state/streak                 // single doc; may not exist yet, then the defaults apply
  targetDays: number                     // streak goal in days, int 1..365, default 30
  minSec: number                         // minimum counted time for a day to count, int 60..86400, default 3600
  restWeekdays: WeekStart[]              // unique, max 6, default []
  best: number                           // longest streak reached, int >= 0, default 0
  bestEndedOn?: string                   // "YYYY-MM-DD", last day of the record streak; present iff best > 0
  modifiedAt: serverTimestamp

users/{uid}/days/{YYYY-MM-DD}            // local day in the user's timezone at write time
  totalSec: number                       // counted session seconds credited to this day, int 0..604800
  sessionCount: number                   // counted sessions credited to this day, int 0..1000
  requiredSec: number                    // minSec in force at the last write to this doc, int 60..86400
  modifiedAt: serverTimestamp

users/{uid}/sessions/{id}                // existing doc, plus:
  day: string                            // NEW, required: "YYYY-MM-DD" of startedAt in the timezone at write time

users/{uid}/goals/primary                // streakTargetDays REMOVED
```

## Semantics (implement exactly this)

- **A day is met** when it has a `days` doc with `totalSec >= (requiredSec ?? settings.minSec)`. A day with no doc is missed. `requiredSec` is a snapshot, so raising `minSec` later does not rewrite finished days.
- **Rest days are neutral:** a **missed** day whose weekday is in `restWeekdays` is skipped. It neither breaks the run nor counts. A **met** rest day counts as a normal met day. The weekday comes from the day key itself (calendar arithmetic, no timezone). Changing `restWeekdays` applies retroactively.
- **Streak:** `run` is the number of met days walking back from **yesterday**, skipping missed rest days, and stopping at the first missed non-rest day, for at most 400 days. `streak = run + (todayMet ? 1 : 0)`. Today's partial progress never breaks a streak. If the walk reaches the lookback limit without breaking, `capped = true` (show `400+`).
- **`endedOn`:** the most recent met day in the streak (`todayKey` when today is met, otherwise the first met day found walking back), or `null` when `streak` is 0.
- **Best record:** whenever the derived `streak > settings.best`, record `best = streak` and `bestEndedOn = endedOn`. It is never lowered automatically (editing or deleting old sessions does not change it). Only the user's explicit `RESET RECORD` sets it back to 0.
- **Counting:** only `counted` sessions contribute (sessions under 60 seconds do not). A session counts toward the day it **started**, in the timezone at write time, which is stored on the session as `day`. A timezone change never reassigns old sessions.

## 1. Pure helpers

`lib/day-utils.ts` (no Firestore, no React). Reuse `zonedDayKey` and `addDaysToKey` from `lib/goal-utils.ts`.

- `weekdayOfKey(key): WeekStart`: pure UTC calendar math (for example `2026-03-08` is `"sun"`).
- `dayContribution(s: { day: string; counted: boolean; durationSec: number }): { day: string; sec: number; count: number }`: `sec = counted ? durationSec : 0`, `count = counted ? 1 : 0`.
- `diffDayContributions(before?: Contribution, after?: Contribution): Map<string, { sec: number; count: number }>`: per-day deltas, keeping only non-zero ones. This handles a move across midnight, a flip across 60 seconds, and an unchanged day touched twice.

`lib/streak-utils.ts` (pure):

```ts
export const STREAK_DEFAULTS = {
  targetDays: 30,
  minSec: 3600,
  restWeekdays: [] as WeekStart[],
  best: 0,
};
export const STREAK_LIMITS = {
  targetDays: [1, 365],
  minSec: [60, 86400],
  maxRestDays: 6,
  lookbackDays: 400,
} as const;
export type DayRecord = { totalSec: number; requiredSec?: number };
export function isDayMet(day: DayRecord | undefined, minSec: number): boolean;
export function computeStreak(args: {
  days: Map<string, DayRecord>;
  settings: { minSec: number; restWeekdays: WeekStart[] };
  todayKey: string;
  lookbackDays?: number;
}): {
  streak: number;
  run: number;
  todayMet: boolean;
  todaySec: number;
  capped: boolean;
  endedOn: string | null;
};
```

## 2. Session manager changes (`lib/managers/session.ts`)

- **Signature:** `createSessionManager(uid, timezone)`. Throw `SessionError("validation")` if the timezone is not a valid IANA zone (`Intl.DateTimeFormat`). Update every call site. `createTimerManager(uid, timezone)` passes it through. Update `useTimer`, the pages, the goal hook and anything else the search finds, using the timezone from the same auth/profile state as the rest of the app.
- **`Session` gains `day: string`.** The converter reads it, and sessions without `day` convert using `zonedDayKey(startedAt, timezone)`.
- **Day totals are maintained inside the existing batches,** so every writer (the timer's `stop()` via `prepareSessionCreate().apply(batch)`, manual create, update, delete, restore) gets them for free:
  - **Prepare phase (reads):** compute the affected day keys. `getDoc` those `days` docs in parallel, plus `state/streak` to get `minSec` (use `STREAK_DEFAULTS.minSec` if it does not exist).
  - **create:** `day = zonedDayKey(startedAt, timezone)` is stored on the session. If `counted`, apply `+sec, +1` to that day.
  - **update:** compute the before contribution from the stored session (`day`, `counted`, `durationSec`) and the after contribution (`day` is recomputed from the new `startedAt` only if `startedAt` changed, otherwise keep the stored one), then apply `diffDayContributions`.
  - **delete:** apply `-before`. **restore:** apply `+before`.
  - **apply phase:** for each non-zero delta, `batch.set(dayRef, { totalSec: max(0, current + dSec), sessionCount: max(0, current + dCount), requiredSec: minSec, modifiedAt: serverTimestamp() })`. Write **values, not `increment`**, so a drifted counter can never make a session save fail on the rules. Never delete a day doc.
  - Uncounted sessions that stay uncounted write no day doc.
- Add a code comment on the known limitation: two devices writing the same day at the same instant can race, and `rebuildDays` repairs it.

## 3. Streak manager (`lib/managers/streak.ts`)

Match the style and error pattern of the other managers.

```ts
export type StreakSettings = {
  targetDays: number;
  minSec: number;
  restWeekdays: WeekStart[];
  best: number;
  bestEndedOn?: string;
};
export type DayTotals = Map<
  string,
  { totalSec: number; sessionCount: number; requiredSec?: number }
>;
export class StreakError extends Error {
  code: "validation" | "permission-denied" | "network" | "unknown";
  field?: "targetDays" | "minSec" | "restWeekdays";
}
```

`createStreakManager(uid: string, timezone: string)` (throw on an empty `uid`):

- `getSettings()` and `subscribeSettings(onChange, onError)`: return `STREAK_DEFAULTS` merged over the doc when it does not exist.
- `updateSettings(patch: { targetDays?; minSec?; restWeekdays? })`: validate against `STREAK_LIMITS` (ints in range, at most 6 unique weekdays), then `setDoc` merge. If the doc is missing, create it with the defaults plus `best: 0`. Set `modifiedAt`. Never touch `best` here.
- `recordBest(streak, endedOn)`: read the doc and write only if `streak > best` (creating it with defaults if missing). Returns whether it wrote.
- `resetBest()`: `best: 0` and remove `bestEndedOn` with `deleteField()`.
- `subscribeDays(fromKey, toKey, onChange: (d: DayTotals) => void, onError)`: `onSnapshot` on the `days` collection with a document-id range (`documentId() >= fromKey`, `<= toKey`). No index is needed.
- `rebuildDays(opts?: { fromKey?; toKey?; fillMissingDay?: boolean }): Promise<{ checked: number; fixed: number }>`: the repair path. Read counted sessions in the range (use the session manager's `listSessionsInRange`, taking each session's stored `day`, or computing it if missing), sum them per day, compare with the existing day docs, and write corrections. Days with a doc but no sessions are set to 0, never deleted. Set `requiredSec` from the current `minSec` on any doc it creates. Use batches of at most 400 writes. If `fillMissingDay`, also write `day` (and `modifiedAt`) on sessions that lack it, and never change a session's existing `day`.

## 4. Hooks and provider

- **Extract `useNow(timezone)`** into `lib/hooks/use-now.ts` from the rollover logic in `use-goal-progress.ts`: it returns `now: Date` that updates just after the next local midnight and on `visibilitychange`. Both `useGoalProgress` and `useStreak` use it. Behavior of the goal hook must not otherwise change, apart from removing the streak parts (audit item 2).
- **`useStreak()`** (`lib/hooks/use-streak.ts`):

  ```ts
  const {
    status,
    settings,
    streak,
    capped,
    todayMet,
    todaySec,
    best,
    endedOn,
    error,
    retry,
  } = useStreak();
  // status: "loading" | "ready" | "error"
  ```

  Get `uid` and `timezone` from the same auth/profile state as the other hooks, and stay `loading` until both exist. Subscribe to the settings and to `days` from `today minus lookbackDays` through today (so today is live and the footer updates on every session save). Compute with `computeStreak`. Re-subscribe when the day rolls over. Errors set `status: "error"`, and `retry()` re-subscribes.

- **Record the best:** an effect, only when `status === "ready"`, that calls `recordBest(streak, endedOn)` when `streak > settings.best`. Guard with a ref so the same value is never written twice, and swallow failures (the next change retries).
- **`components/streak-provider.tsx`:** `StreakProvider` calls `useStreak()` once and shares it. Export `useStreakContext()`, which throws outside the provider. Mount it in `app/layout.tsx` next to the goal and timer providers (it must not subscribe on login or register routes).
- Document in a comment that Firestore reads are cheapest with offline persistence enabled, since up to 400 small docs load once and later only changes are billed.

## 5. UI

**Footer (`components/daily-goal.tsx`):** replace the streak span with `STREAK {streak}d (GOAL {settings.targetDays}d)`, or `STREAK {400}+d (...)` when `capped`. States: loading and error show `STREAK --`. Keep the existing classes and add `whitespace-nowrap`, so it never wraps onto two lines. Make it a Next `Link` to `/goals` with an outline on hover and focus, never a filled background.

**`/goals` streak panel** (`app/goals/_components/streak-panel.tsx`), a bordered card above the content header, outside the list's count, search, filter and sort:

- Rows: `STREAK 7d / 30d` with the shared `ProgressBar` (`value={streak}`, `max={targetDays}`, `outline`), `BEST 12d` with `ENDED 2026-10-10` muted (`NONE YET` when best is 0), `MIN PER DAY 1h`, `REST DAYS SAT, SUN` (or `NONE`).
- An `EDIT` headlessui `Button` opens the settings dialog.

**Settings dialog** (`app/goals/_components/streak-settings-dialog.tsx`), headlessui `Dialog` + `Transition`, design language as on the other forms:

- **Streak goal (days):** a numeric input, 1 to 365.
- **Minimum time per day:** the shared `DurationInput` (`1h`, `30m`, `1:30`), 1 minute to 24 hours, with a live preview. A muted line: `A DAY COUNTS WHEN YOU LOG AT LEAST THIS MUCH COUNTED TIME. SESSIONS UNDER 1M DON'T COUNT. SEPARATE FROM YOUR DAILY GOAL.`
- **Rest days:** seven headlessui `Checkbox`es in the user's `weekStart` order. Once 6 are checked, the unchecked ones are disabled. A muted line: `A MISSED REST DAY NEVER BREAKS THE STREAK. APPLIES TO PAST DAYS TOO. A NEW MINIMUM APPLIES ONLY TO DAYS FROM NOW ON.`
- **Best record:** read-only `BEST 12d`, and a `RESET RECORD` button that opens the shared `ConfirmDialog` and then calls `resetBest()`.
- **Repair:** a `REPAIR DAY TOTALS` button that opens a `ConfirmDialog` explaining that it recalculates totals from your sessions, then calls `rebuildDays({ fillMissingDay: true })` and shows `CHECKED n, FIXED m` when done.
- Buttons `SAVE [CTRL+ENTER]` and `CANCEL [ESC]`. `SAVE` is disabled until something changed. Catch `StreakError` and show `error.field` messages under the field, or a banner otherwise. Show `SAVING...` while in flight and prevent double submits. Shortcuts use `Shortcut` and `KbdShortcuts`, never hardcoded.

## 6. Firestore rules

Modify `firestore.rules`, keeping its style and every rule outside the collections below. This sketch shows intent, and the emulator tests decide correctness.

```txt
function validDay(d, id) {
  return id.matches('^\\d{4}-\\d{2}-\\d{2}$')
    && d.keys().hasOnly(['totalSec','sessionCount','requiredSec','modifiedAt'])
    && d.keys().hasAll(['totalSec','sessionCount','requiredSec','modifiedAt'])
    && d.totalSec is int && d.totalSec >= 0 && d.totalSec <= 604800
    && d.sessionCount is int && d.sessionCount >= 0 && d.sessionCount <= 1000
    && d.requiredSec is int && d.requiredSec >= 60 && d.requiredSec <= 86400
    && d.modifiedAt == request.time;
}

function validStreak(d) {
  return d.keys().hasOnly(['targetDays','minSec','restWeekdays','best','bestEndedOn','modifiedAt'])
    && d.keys().hasAll(['targetDays','minSec','restWeekdays','best','modifiedAt'])
    && d.targetDays is int && d.targetDays >= 1 && d.targetDays <= 365
    && d.minSec is int && d.minSec >= 60 && d.minSec <= 86400
    && d.restWeekdays is list && d.restWeekdays.size() <= 6
    && d.restWeekdays.toSet().size() == d.restWeekdays.size()
    && d.restWeekdays.hasOnly(['mon','tue','wed','thu','fri','sat','sun'])
    && d.best is int && d.best >= 0 && d.best <= 100000
    && (d.best == 0 || ('bestEndedOn' in d && d.bestEndedOn.matches('^\\d{4}-\\d{2}-\\d{2}$')))
    && d.modifiedAt == request.time;
}
```

- `users/{uid}/days/{day}`: `read` owner. `create` and `update` owner with `validDay`. `delete` is `false`.
- `users/{uid}/state/streak`, matched **explicitly** (do not use a `state/{doc}` wildcard, and keep the `activeTimer` rule as it is): `read` owner. `create` owner with `validStreak`. `update` owner with `validStreak` and `request.resource.data.best >= resource.data.best || request.resource.data.best == 0` (raise automatically, or reset to 0 by the user). `delete` is `false`.
- **Sessions:** add `day` to the `hasOnly` and `hasAll` lists, as a string matching `^\d{4}-\d{2}-\d{2}$`. The rules cannot verify it against the timezone, so say that in a comment.
- **Goals:** remove `streakTargetDays` from the goal rules (audit item 1).
- No new indexes. State that explicitly.

## 7. Tests and deployment

1. Unit-test the pure helpers if the project has a runner:
   - `computeStreak`: no days; yesterday and the day before met with today unmet (run 2); today met adds 1; a gap breaks the run; a missed rest day is skipped; a met rest day counts; a `requiredSec` snapshot (a day with 1h met against a snapshot of 1h while the current `minSec` is 3h); a day without `requiredSec` uses the current `minSec`; 400 consecutive met days gives `capped`; `endedOn` for a today-met and a today-unmet streak.
   - `weekdayOfKey`, `diffDayContributions` (a move across midnight, a flip across 60 seconds, an unchanged day), and `addDaysToKey` across month and year ends.
2. Rules tests in the emulator. Allowed: a valid `days` doc; `state/streak` create, update and reset of `best` to 0; a session with `day`. Denied: a bad day id; negative or oversized totals; `best` decreasing to a non-zero value; 7 rest days; duplicate or unknown weekdays; a `days` delete; a session without `day`; the removed `streakTargetDays` on goals; another user's data.
3. Flow tests in the emulator: log a counted session and check the day doc and the footer streak update live. Log one under 60 seconds and check nothing changes. Edit a session across midnight and check both days. Delete and restore. Set rest days and a new minimum. Reach a new best and check it is recorded and survives a deleted session. Reset the record. Corrupt a day total by hand and repair it with `REPAIR DAY TOTALS`.
4. Run typecheck, lint and build, and grep that no old streak code remains in the goal files.
5. **Deploy rules:** print `firebase use` and the diff of `firestore.rules`, then run `firebase deploy --only firestore:rules`. If the CLI is missing, not logged in, or lacks permission, stop and report the exact command.

## Output

Report the files you created, changed and deleted, every call site you updated for the timezone argument, whether offline persistence is enabled, the test results, the deployment result, and anything you could not do as specified.
