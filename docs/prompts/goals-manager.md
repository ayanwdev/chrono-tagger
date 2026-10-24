---
target:
  - lib/managers/goal.ts (new)
  - lib/goal-utils.ts (new)
  - lib/hooks/use-goal-progress.ts (new)
  - lib/managers/session.ts (small addition: subscribeSessions)
  - firestore.rules
depends-on:
  - lib/ids.ts
  - lib/session-utils.ts
  - lib/managers/{session,tag,book,category}.ts
---

# Goal manager, progress and streak logic

Build the data layer for goals: CRUD in a manager, pure functions that compute progress and streaks from sessions, and one hook that keeps everything live. **No UI yet.** Do not touch the status bar, the timer page, or create a `/goals` page. The hook only needs to expose what the status bar will later need (`DAILY GOAL 44%`, spent and target hours, `STREAK 7d (GOAL 30d)`).

This prompt assumes the session manager prompt has been implemented (`lib/managers/session.ts` with `listSessionsInRange`, and the `counted + deletedAt + startedAt DESC` index). If `lib/managers/session.ts` does not exist, stop and report.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `lib/managers/session.ts`, `lib/session-utils.ts`, `lib/ids.ts`, and the tag, book and category managers (types, error pattern, `getTag` / `getBook` / `getCategory`).
3. Read how existing pages get `uid`, `timezone` and `weekStart` from the profile state, `firestore.rules`, `firestore.indexes.json`, and `package.json`. Check whether a date library (`date-fns-tz`, `luxon`, `dayjs`) is already a dependency. Use it for timezone math if so. Otherwise use `Intl` and add no dependency.
4. List what you will change before changing it.

## Final model

```txt
users/{uid}/goals/{id}
  period: "primary" | "daily" | "weekly" | "monthly"   // primary = the main daily goal
  name?: string                          // NEW. 1-32 chars, trimmed, omitted when empty
  targetSec: number                      // integer seconds, 60..max for the period
  tagIds: string[]                       // CHANGED: always present. max 2, [] when unused
  categoryIds: string[]                  // CHANGED: always present. max 2, [] when unused
  bookIds: string[]                      // CHANGED: always present. max 2, [] when unused
  streakTargetDays?: number              // NEW. primary only, integer 1..365
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null
  // no `spent`: computed from counted sessions in the current period
```

Rules for this model:

- **The primary goal is a singleton with the fixed doc id `primary`.** The database then guarantees there is only one, with no query and no race. Every other goal uses `newId("goal")` (`GOAL_` plus 20 characters).
- `primary` takes no tags, categories or books, and the three arrays must be empty. Any other goal needs **at least one** non-empty filter, since a filterless goal would just duplicate the primary.
- `targetSec` limits: at least 60 (shorter sessions never count). At most 86,400 for `primary` and `daily`, 604,800 for `weekly`, and 2,678,400 for `monthly`.
- `streakTargetDays` exists only on the primary goal.
- Goals are never hard-deleted. A soft-deleted primary is revived by `setPrimaryGoal`.

## Semantics (implement exactly this)

- **Period:** `primary` and `daily` use the user's local day. `weekly` runs from the most recent `weekStart` day on or before today, for 7 days. `monthly` is the local calendar month. All boundaries use `users/{uid}.timezone`, and the weekly boundary uses its `weekStart` (`"mon" | ... | "sun"`). Ranges are start-inclusive and end-exclusive.
- **Which sessions count:** only `counted == true`, not deleted, and whose **`startedAt`** falls in the period. A session crossing midnight counts fully on the day it started.
- **Matching:** `primary` matches every session. For other goals, within one filter type the goal matches if the session has **any** of the goal's ids. A goal with several non-empty filter types needs **all** of those types to match. Empty types are ignored. Categories match the session's `categoryIds` snapshot, so recategorizing a tag does not rewrite history.
- **Contribution:** a matching session adds its full `durationSec` to each goal it matches. It is not split between goals, so goals can add up to more than real time. This is intended.
- **Percent** is not capped at 100.
- **Streak (primary only):** `run` is the number of consecutive days immediately **before today** whose total counted time is at least `targetSec`. `streak = run + (todayMet ? 1 : 0)`. Today's partial progress never breaks a streak. Look back at most 90 days (`STREAK_LOOKBACK_DAYS`). If `run` reaches 90, set `capped: true` so the UI can show `90+`. Past days are judged against the **current** target (a known limitation).

## 1. `lib/goal-utils.ts` (pure, no Firestore, no React)

```ts
export type GoalPeriod = "primary" | "daily" | "weekly" | "monthly";
export type WeekStart = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const GOAL_LIMITS = {
  maxGoals: 20,
  filterMax: 2,
  nameMax: 32,
  minTargetSec: 60,
  maxStreakDays: 365,
  maxTargetSec: {
    primary: 86400,
    daily: 86400,
    weekly: 604800,
    monthly: 2678400,
  },
  streakLookbackDays: 90,
} as const;
```

Functions:

- `zonedDayKey(date, timezone): string`: `"YYYY-MM-DD"` for that instant in the timezone.
- `startOfZonedDay(date, timezone): Date`: the instant of local midnight (DST safe: compute the offset at the guessed instant, then re-check it).
- `addDaysToKey(key, days): string`: pure calendar arithmetic on `"YYYY-MM-DD"` strings (use UTC date math), used for walking the streak and computing week ends.
- `periodRange(period, now, timezone, weekStart): { start: Date; end: Date }`.
- `sessionMatchesGoal(session: { tagIds; categoryIds; bookIds }, goal: { period; tagIds; categoryIds; bookIds }): boolean`.
- `goalProgress(goal, sessions, now, timezone, weekStart): GoalProgress` where `GoalProgress = { goalId; spentSec; targetSec; percent; remainingSec; met; start; end }`. It only counts sessions with `counted` and `startedAt` in the range. `percent = floor(spentSec / targetSec * 100)`, `remainingSec = max(0, target - spent)`, `met = spent >= target`.
- `dailyTotals(sessions, timezone): Map<string, number>`: counted `durationSec` summed per day key of `startedAt`.
- `computeStreak({ totals, todaySpentSec, targetSec, todayKey, lookbackDays }): { streak; capped; todayMet }`.
- `autoGoalLabel(goal, itemNames: string[]): string`: used when `name` is empty, e.g. `MATHS + READING · DAILY 2H` or `PRIMARY · DAILY 6H`. Reuse the existing duration formatter from `lib/format.ts`.

## 2. `lib/managers/goal.ts`

Match the style and error pattern of the other managers.

```ts
export type Goal = {
  id: string;
  period: GoalPeriod;
  name?: string;
  targetSec: number;
  tagIds: string[];
  categoryIds: string[];
  bookIds: string[];
  streakTargetDays?: number;
  createdAt: Date;
  modifiedAt: Date;
  deletedAt: Date | null;
};
export type GoalInput = {
  period: "daily" | "weekly" | "monthly";
  targetSec: number;
  name?: string;
  tagIds?: string[];
  categoryIds?: string[];
  bookIds?: string[];
};
export type PrimaryGoalInput = {
  targetSec: number;
  name?: string;
  streakTargetDays?: number;
};
export class GoalError extends Error {
  code: GoalErrorCode;
  field?:
    | "period"
    | "targetSec"
    | "name"
    | "tagIds"
    | "categoryIds"
    | "bookIds"
    | "streakTargetDays";
}
// codes: validation, not-found, item-not-found, duplicate-goal, goal-limit, permission-denied, network, unknown
```

Export `createGoalManager(uid: string)`. Throw `GoalError("validation")` if `uid` is empty. Convert Timestamps in one `toGoal(doc)` converter. Never write `undefined`: omit optional fields, or use `deleteField()` when clearing on update.

**Validation** (before any write): `GOAL_LIMITS` for target and name, ids must pass `isId` for their type (`TAG_`, `CAT_`, `BOOK_`), no duplicates within a list, at most 2 per list, at least one filter for non-primary goals. For **newly added** ids, the item must exist and not be soft-deleted (`getTag`, `getBook`, `getCategory`), otherwise `item-not-found` with the field. Ids a goal already had are never re-checked, so deleting a tag does not break its goals.

**Functions:**

- `createGoal(input): Promise<Goal>`: validate, enforce at most `maxGoals` non-deleted non-primary goals (`goal-limit`), and reject an exact duplicate (`duplicate-goal`: same period and the same filter sets, compared ignoring order). Write with `setDoc` at `newId("goal")`, `createdAt` and `modifiedAt` as `serverTimestamp()`, `deletedAt: null`.
- `setPrimaryGoal(input): Promise<Goal>`: upsert the doc `primary`. If it does not exist, `setDoc` it with `createdAt`. If it exists (even soft-deleted), `updateDoc` and keep `createdAt` and clear `deletedAt`. `period: "primary"` and all three arrays `[]`.
- `updateGoal(id, patch): Promise<Goal>`: patch is `{ period?, targetSec?, name?: string | null, tagIds?, categoryIds?, bookIds? }` (arrays replace the old value, `null` clears the name). Re-validate the **final merged state** (limits, at least one filter, duplicates, the goal cap is not re-checked). Throw `not-found` if missing or soft-deleted. Reject the id `primary` with `validation` ("use setPrimaryGoal"). If nothing changed, return the goal without writing. Set `modifiedAt`.
- `deleteGoal(id): Promise<void>`: soft delete (`deletedAt` and `modifiedAt`). `not-found` if missing or already deleted. Works for `primary` too.
- `getGoal(id): Promise<Goal | null>`: null if missing or soft-deleted. `getPrimaryGoal()` is a shortcut for `getGoal("primary")`.
- `listGoals(): Promise<Goal[]>`: all non-deleted goals ordered: primary first, then period (daily, weekly, monthly), then `createdAt` ascending. Query only `deletedAt == null` and sort client-side, so no index is needed.
- `subscribeGoals(onChange: (goals: Goal[]) => void, onError: (e: GoalError) => void): Unsubscribe`: the same query as `onSnapshot`, with the same ordering.

Add a comment at the end of the file with the Security Rules requirements (section 5). No new indexes are needed.

## 3. `lib/managers/session.ts`: add `subscribeSessions`

Small addition only, skip it if it already exists:

```ts
subscribeSessions(
  filters: { from: Date; to?: Date; countedOnly?: boolean },
  onChange: (sessions: Session[]) => void,
  onError: (e: SessionError) => void,
): Unsubscribe
```

The same query as `listSessions` (`deletedAt == null`, `orderBy("startedAt", "desc")`, the range and `counted` filters) as an `onSnapshot`, with `limit(2000)`, converting through the existing `toSession`. It uses the existing indexes, so add none.

## 4. `lib/hooks/use-goal-progress.ts`

```ts
type GoalWithProgress = { goal: Goal; progress: GoalProgress };
type PrimaryProgress = GoalWithProgress & {
  streak: number;
  streakCapped: boolean;
  todayMet: boolean;
};
const { status, goals, primary, error, retry } = useGoalProgress();
// status: "loading" | "ready" | "error". goals excludes the primary, ordered like listGoals. primary is null when none is set.
```

- Create the managers with `useMemo`. Get `uid`, `timezone` and `weekStart` from the same auth/profile state as the pages, and stay in `loading` until all three exist. Use one instance per page (a single set of listeners).
- **Goals:** `subscribeGoals`. Unsubscribe on unmount.
- **Live sessions:** if there is at least one goal, `subscribeSessions({ from, countedOnly: true })` where `from` is the earliest `start` from `periodRange` among the periods in use (a weekly goal can start before the month, a month goal before the week). Re-subscribe when `from` changes, and ignore snapshots from a replaced subscription.
- **Streak history:** if a primary goal exists, `listSessionsInRange({ from: startOfZonedDay(today minus 90 days), to: startOfToday, countedOnly: true })` once, then `dailyTotals`. Refetch only when the day rolls over. Today's total always comes from the live data.
- **Rollover:** keep a `now` state. Schedule a `setTimeout` to just after the next local midnight, and recompute `now` on `visibilitychange` (background tabs throttle timers). A new day changes the periods and the live window.
- Memoize progress and streak computations. Errors from any listener set `status: "error"` and `error`. `retry()` re-subscribes. Never leave an unhandled rejection. Clean up every listener and timer.

## 5. Firestore rules

Modify `firestore.rules`. Keep its style and every rule outside the goals collection. Reuse the `idsOk(list, prefix, max)` helper if it exists (the session rules define it). If it is missing, add it with the same signature. This sketch shows the intent. The tests decide correctness:

```txt
function validGoal(d, id) {
  return d.keys().hasOnly(['period','name','targetSec','tagIds','categoryIds','bookIds','streakTargetDays','createdAt','modifiedAt','deletedAt'])
    && d.keys().hasAll(['period','targetSec','tagIds','categoryIds','bookIds','createdAt','modifiedAt','deletedAt'])
    && (id == 'primary'
        ? (d.period == 'primary' && d.tagIds.size() == 0 && d.categoryIds.size() == 0 && d.bookIds.size() == 0
           && (!('streakTargetDays' in d) || (d.streakTargetDays is int && d.streakTargetDays >= 1 && d.streakTargetDays <= 365)))
        : (id.matches('^GOAL_[A-Za-z0-9]{20}$') && d.period in ['daily','weekly','monthly'] && !('streakTargetDays' in d)
           && d.tagIds.size() + d.categoryIds.size() + d.bookIds.size() >= 1))
    && idsOk(d.tagIds, 'TAG', 2) && idsOk(d.categoryIds, 'CAT', 2) && idsOk(d.bookIds, 'BOOK', 2)
    && d.targetSec is int && d.targetSec >= 60
    && d.targetSec <= (d.period == 'weekly' ? 604800 : (d.period == 'monthly' ? 2678400 : 86400))
    && (!('name' in d) || (d.name is string && d.name.size() >= 1 && d.name.size() <= 32))
    && d.modifiedAt == request.time
    && (d.deletedAt == null || d.deletedAt is timestamp);
}
```

For `users/{uid}/goals/{id}`:

- `read`: owner.
- `create`: owner, `validGoal(request.resource.data, id)`, `createdAt == request.time`, `deletedAt == null`.
- `update`: owner, `validGoal(request.resource.data, id)`, and `createdAt` unchanged. Soft delete and revive are updates.
- `delete`: `false`.

The rules cannot count documents, so the 20-goal cap and duplicate detection live in the manager only. Say so in a comment.

## 6. Tests and deployment

1. Unit-test `goal-utils` if the project has a test runner:
   - `periodRange` for `Asia/Dhaka` and for a DST zone (`America/New_York` around 8 March and 1 November 2026), for `weekStart` `mon` and `sun`, and for month ends including February.
   - `sessionMatchesGoal`: OR within a type, AND across types, empty types ignored, primary matches everything.
   - `goalProgress`: uncounted sessions ignored, boundary sessions at exactly `start` and `end`, no cap at 100%.
   - `computeStreak`: today unmet does not break the streak, a gap breaks it, the cap at 90, an empty history.
2. Test the rules in the emulator (`@firebase/rules-unit-testing`, run with `firebase emulators:exec`). Add the dev dependency and a test file only if none exists. Allowed: the primary at id `primary` with empty arrays and `streakTargetDays`; a daily goal with a tag; a soft delete and a revive. Denied: `period: "daily"` at id `primary`; the primary with a tag; a non-primary goal with no filters; 3 tags; a weekly target over 604,800; a daily target under 60; `streakTargetDays` on a non-primary goal; a wrong id prefix; another user's data; a hard delete.
3. Run the manager and hook flows against the emulator: create, update, duplicate rejection, the 20-goal cap, `setPrimaryGoal` upsert and revive, and `subscribeGoals`. Add a session and see progress change in the hook without a refresh.
4. Run typecheck, lint and build.
5. **Deploy rules:** print `firebase use` (the active project) and the diff of `firestore.rules`, then run `firebase deploy --only firestore:rules`. If the CLI is missing, not logged in, or lacks permission, do not work around it: stop and report the exact command. Indexes are unchanged by this prompt.

## Output

Report the files you created or changed, whether a date library was used or `Intl`, the test results, the deployment result (project id and rules status), and anything you could not do as specified.
