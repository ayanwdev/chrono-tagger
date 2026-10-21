---
target:
  - lib/managers/timer.ts
  - lib/session-utils.ts
  - lib/hooks/use-timer.ts (match the existing hook location)
depends-on:
  - lib/ids.ts
  - lib/managers/{tag,book,project}.ts (read only)
  - components/panel.tsx (small edit)
  - app/page.tsx (wire-up)
---

# Timer manager

Build the logic behind the timer page. The page already has an ADD button (opens the `Panel`), a clock (`01:23:45`), a START button and a RESET button. The running timer lives in Firestore (`users/{uid}/state/activeTimer`), so a reload or a second tab picks up the same timer. Stopping the timer saves a session.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read the timer page, `components/panel.tsx` (note `PanelSelection`, `PANEL_LIMITS` and its TODO), and `CtrlButton` (does it support `disabled`? how does it handle shortcuts?).
3. Read `lib/managers/tag.ts`, `book.ts` and `project.ts` for the error pattern, style and types. Read `lib/ids.ts`, `lib/format.ts` and `lib/firebase.ts`. Note whether offline persistence is enabled in `lib/firebase.ts`. Report it, but do not change it.

## Models

```txt
users/{uid}/state/activeTimer            // exists only while a timer is running or paused
  startedAt: timestamp                   // client time (Timestamp.now())
  tagIds: string[]                       // max 2
  bookIds: string[]                      // max 4
  projectId?: string                     // max 1, omitted when none
  pausedAt?: timestamp                   // present only while paused (the open pause)
  pauses: { start: timestamp, end: timestamp }[]   // CLOSED pauses only, max 200, [] at start

users/{uid}/sessions/{id}                // id from newId("session")
  startedAt, endedAt: timestamp          // UTC
  pauses: { start: timestamp, end: timestamp }[]   // NEW. normalized, sorted, non-overlapping, inside [startedAt, endedAt], [] if none
  pausedSec: number                      // NEW. derived: floor(sum of pauses in ms / 1000)
  durationSec: number                    // CHANGED: floor((endedAt - startedAt - pausedMs) / 1000), never negative
  counted: boolean                       // durationSec >= 60, set on write
  tagIds: string[]                       // max 2
  categoryIds: string[]                  // snapshot of the tags' categoryId, deduped, max 2
  bookIds: string[]                      // max 4
  projectId?: string
  billingRateSnapshot?: number
  note?: string
  createdAt, modifiedAt: serverTimestamp
  deletedAt: timestamp | null
```

Update and redeploy firestore rules

Notes on the model:

- The open pause lives in `pausedAt`, never inside the array. Firestore cannot edit one array element in place, so only closed pauses are appended.
- `serverTimestamp()` cannot be used inside arrays, so pauses use `Timestamp.now()` (client time), like `startedAt`.
- `pausedSec` is redundant on purpose. Security Rules cannot sum an array, so this field lets them check the duration. It also supports queries (Firestore cannot query inside array elements).
- `pauses` is always present on both documents, as an empty array when there are none. Sessions made later by a manual-add flow also use `pauses: []`.
- No data exists yet, so no migration is needed.

## Stack

- TypeScript, Firebase v9 modular SDK. Import `db` from `@/lib/firebase` and `newId` / `isId` from `@/lib/ids`.
- Match the style and error pattern of the existing managers.
- Prefer `writeBatch` over `runTransaction`, because transactions fail while offline and batches queue. Read current state with `getDoc` (it falls back to the cache offline) before writing.
- Do not modify the tag, book, project or category managers, `CtrlButton`, or `KbdShortcuts`.

## 1. `lib/session-utils.ts` (pure, no Firestore)

Shared with the future session manager (manual add, edit, delete).

- `MIN_COUNTED_SEC = 60` and `isCounted(durationSec)` which is `>= 60`.
- `MAX_PAUSES = 200`.
- `type Pause = { start: Date; end: Date }`.
- `sumPausesMs(pauses: Pause[]): number`.
- `normalizePauses(pauses, startedAtMs, endedAtMs): Pause[]`. It never throws, so a clock glitch cannot block saving:
  1. Sort by `start`.
  2. Clamp each pause into `[startedAt, endedAt]`.
  3. Drop pauses with `end <= start` after clamping.
  4. Merge overlapping or touching pauses.
- `computeSessionTimes({ startedAtMs, endedAtMs, pauses }): { pauses: Pause[]; pausedSec: number; durationSec: number }`:
  - `pauses = normalizePauses(...)`.
  - `pausedMs = sumPausesMs(pauses)`.
  - `pausedSec = floor(pausedMs / 1000)`.
  - `durationSec = max(0, floor((endedAtMs - startedAtMs - pausedMs) / 1000))`.
  - `minDurationSec = 60`. every session must at least be 60 sec.
- `snapshotCategoryIds(tags)`: the tags' `categoryId` values, skipping unset ones, deduplicated, original order.
- `pickBillingRate(tags)`: the highest `billingRate` among tags with `billable === true` and a numeric rate. `undefined` if none.

## 2. `lib/managers/timer.ts`

```ts
export const TIMER_LIMITS = { tags: 2, books: 4, projects: 1 } as const;
export type TimerSelection = {
  tagIds: string[];
  bookIds: string[];
  projectIds: string[];
}; // projectIds has at most 1
export type TimerStatus = "idle" | "running" | "paused";
export type ActiveTimer = {
  startedAt: Date;
  selection: TimerSelection;
  pausedAt: Date | null;
  pauses: Pause[];
};
export type StopResult = {
  sessionId: string;
  durationSec: number;
  pausedSec: number;
  counted: boolean;
};
export class TimerError extends Error {
  code: TimerErrorCode;
  field?: "tagIds" | "bookIds" | "projectIds";
}
// codes: validation, not-running, already-running, item-not-found, pause-limit, permission-denied, network, unknown
```

Export `createTimerManager(uid: string)`. Throw `TimerError("validation")` if `uid` is empty. The manager maps `projectIds[0]` to the stored `projectId`. The documents store `projectId`, but the public type uses `projectIds` so it matches the `Panel`.

**Selection validation** (used by `start` and `updateSelection`):

- Limits from `TIMER_LIMITS`, no duplicate ids, and ids must pass `isId` for their type (`TAG_`, `BOOK_`, `PRJ_`).
- Every selected item must exist and not be soft-deleted (`getDoc` in parallel). Otherwise throw `item-not-found` with the right `field`.
- An empty selection is valid. Tags are optional.

**Functions:**

- `subscribe(onChange: (t: ActiveTimer | null) => void, onError: (e: TimerError) => void): Unsubscribe`: `onSnapshot` on the activeTimer doc. Convert Timestamps to Dates (including every pause). Fire with `null` when the doc does not exist.
- `start(selection)`: throw `already-running` if the doc exists. Create it with `startedAt: Timestamp.now()`, `pauses: []`, and the validated selection. Omit `projectId` when none.
- `pause()`: read the doc. Throw `not-running` if missing. No-op if already paused. Throw `pause-limit` if `pauses.length >= MAX_PAUSES`, so the user finds out now and not at resume. Otherwise set `pausedAt: Timestamp.now()`.
- `resume()`: read the doc. Throw `not-running` if missing. No-op if not paused. Build `{ start: pausedAt, end: Timestamp.now() }`. If `end <= start` (clock skew), skip the pause and only remove `pausedAt`. Otherwise do one `updateDoc` with `pauses: arrayUnion(pause)` and `pausedAt: deleteField()`. Never read-modify-write the array.
- `updateSelection(selection)`: validate, then write `tagIds`, `bookIds` and `projectId` (use `deleteField()` when there is no project). Throw `not-running` if there is no timer. Changes apply to the whole session, since there is no per-tag history.
- `stop(opts?: { note?: string }): Promise<StopResult | null>`:
  1. Read the activeTimer doc. Throw `not-running` if missing.
  2. `endedAt = pausedAt ?? Timestamp.now()`. If it is paused, the session ends at the pause start, so the open pause is discarded and a long trailing pause is never counted.
  3. `computeSessionTimes({ startedAtMs, endedAtMs, pauses })` gives the normalized `pauses`, `pausedSec` and `durationSec`.
  4. If `durationSec === 0`, treat it as an accidental press: delete the activeTimer doc, save nothing, and return `null`.
  5. Read all selected docs with `getDoc` in parallel. Use the tags for `categoryIds` (`snapshotCategoryIds`) and `billingRateSnapshot` (`pickBillingRate`). Read the tags even if they are soft-deleted. Skip any doc that does not exist, so a batch write never targets a missing doc.
  6. One `writeBatch`:
     - Create `sessions/{newId("session")}` with every field from the model. `counted = isCounted(durationSec)`. Write `pauses` as `{ start, end }` Timestamps (an empty array if none). Omit `projectId`, `billingRateSnapshot` and `note` when unset (trim the note, ignore empty). `createdAt` and `modifiedAt` use `serverTimestamp()`. `deletedAt: null`.
     - Delete the activeTimer doc.
     - Set `lastUsedAt = endedAt` on every selected tag, book and project that exists. This applies to every session, counted or not.
     - Only if `counted` and there is a project: `spentSec: increment(durationSec)` on the project.
  7. Return `{ sessionId, durationSec, pausedSec, counted }`.
- `discard()`: delete the activeTimer doc without saving. Idempotent.

Sessions under 60 seconds are stored with `counted: false`. They must not touch `spentSec`.

Export a pure helper `getElapsedSec(timer: ActiveTimer, nowMs: number): number`, which is `floor((min(nowMs, pausedAt ?? nowMs) - startedAt - sumPausesMs(pauses)) / 1000)`, never negative. Add `formatClock(totalSec)` to `lib/format.ts`: `HH:MM:SS`, hours at least two digits with no cap, never negative.

Known limitation to note in a comment: pause and resume use read-then-write without a transaction, so two devices acting in the same instant can race. `arrayUnion` keeps resumes safe from lost updates.

## 3. `useTimer()` hook

Create one instance at the page level only (a single listener).

```ts
const {
  status, // "loading" | "idle" | "running" | "paused"
  elapsedSec, // integer
  display, // "HH:MM:SS", or "--:--:--" while loading
  selection, // TimerSelection
  setSelection, // (next: TimerSelection) => void, drop-in for Panel's onChange
  toggle, // idle -> start, running -> pause, paused -> resume
  reset, // stop and save
  discard, // exposed but not wired to any button
  busy,
  lastResult,
  error,
  clearError,
} = useTimer();
```

- Subscribe in an effect keyed on the manager, and unsubscribe on unmount. Never call the manager without a `uid` (use the same auth state as the pages).
- `selection`: while the timer is running or paused it comes from the live activeTimer doc. While idle it is local state, kept after `reset` so the next session can reuse it, and it is not persisted across reloads.
- `setSelection`: idle updates local state. Running or paused calls `updateSelection`, serialized so rapid changes cannot be applied out of order. On failure set `error` and keep showing the server state.
- **Ticking:** while running, use `setInterval` (250ms) and compute `elapsedSec` from `getElapsedSec(timer, Date.now())`. Only set state when the whole second changes. Never use an incrementing counter. While paused, no interval: show the frozen value. Also recompute on `visibilitychange`, since background tabs throttle timers.
- `busy` is true while a write is in flight. Ignore calls while busy.
- `reset`: no-op when idle. Otherwise call `stop()` and put the result in `lastResult`, cleared automatically after 5 seconds.
- Catch `TimerError` and expose it as `error`. Never let a promise rejection go unhandled.

## 4. Wire the timer page

Edit the timer page (`app/page.tsx`, follow the comment instructions) and add one small hook file, `lib/hooks/use-selection-names.ts`. Keep `panelOpen` as local state and take `selection` / `setSelection` from `useTimer()` for the existing `<Panel value={selection} onChange={setSelection} .../>`.

### Clock and buttons

- The clock `<h1>` shows `display` and keeps its existing classes.
- START button: `text` is `start`, `pause` or `resume` depending on `status`. Same shortcut (`ctrl+spc`), action `toggle`.
- RESET button: action `reset`. Disabled when `status` is `idle` or `loading`. Keep shortcut `ctrl+s`.
- Disable START and RESET while `busy` or `loading`. If `CtrlButton` has no `disabled` prop, guard inside the actions instead of editing it. The ADD button and the selection summary are never disabled by `busy`.

### ADD button and selection summary

The area above the clock shows one of two things:

- **Selection empty** (no tags, no books, no project): the existing ADD button (`text="add"`, `shortcut="ctrl+a"`, action opens the panel).
- **Anything selected:** the ADD button is **replaced** by a text summary. For now it is text only, with no other controls.

Summary format, one line each, in this order, and a line is rendered only when that group has items:

```txt
[project: <name>]
[tags: <name>, <name>]
[books: <name>, <name>, <name>]
```

- Items in a group are joined with `, `, in selection order.
- Write the labels lowercase in the source and use the same uppercase styling as the `CtrlButton` text, so it matches the rest of the UI. The brackets and labels are muted, and the names use the normal text color.
- Each line is `truncate` with the full text in a `title` attribute. The block is centered, `text-sm`, and no wider than about `min(90vw, 32rem)`.
- The whole summary is **one `<button type="button">`** (not a plain `div`). Clicking it, or pressing Enter or Space on it, runs the same action as ADD: `setPanelOpen(true)`. It needs at least a 44px tap target and a visible focus style (1px outline, not a filled block). Give it an `aria-label` that says it edits the selection.
- **Reserve a fixed height** for this whole area (about `h-20`, sized for three lines plus padding), with the content vertically centered. The ADD button and the summary both sit in that box, so swapping them never moves the clock.
- While `status === "loading"`, render the box empty (neither ADD nor the summary). On a reload with a running timer, ADD must not flash before the real selection arrives.

**The `ctrl+a` shortcut must keep working while the summary is shown.** Check how `CtrlButton` registers its shortcut. If the shortcut is registered inside `CtrlButton`, it disappears when the button unmounts. In that case register `ctrl+a` at page level through `KbdShortcuts` while the summary is rendered, and never hardcode key listeners. It must open the panel, exactly like the ADD button did. It must not fire twice while the ADD button is rendered.

**Focus:** when the panel closes, focus returns to whichever trigger is currently rendered (the ADD button or the summary button). Ticking the first item while the panel is open swaps ADD for the summary behind it, so do not rely on the original element still existing.

### Name lookup: `lib/hooks/use-selection-names.ts`

```ts
const { tags, books, projects } = useSelectionNames(selection);
// each is string[]: tags and books in selection order, projects has 0 or 1 item
```

- Get `uid` and `timezone` from the same auth/profile state the pages use. Create `createTagManager(uid)`, `createBookManager(uid)` and `createProjectManager(uid, timezone)` with `useMemo`. Never call a manager without them.
- Resolve ids with `getTag`, `getBook` and `getProject`. Keep a name cache keyed by id (ids are prefixed, so they are unique across types) in state, and fetch only ids not already cached, in parallel with `Promise.allSettled`. Merge results with a functional `setState`, so older responses can never overwrite newer ones and no staleness guard is needed.
- While an id is unresolved, show `…`. If the manager returns `null` (missing or soft-deleted), show `DELETED`. If the fetch fails, show `?` and retry the next time the selection changes. Never throw or surface an error banner for this.
- The cache lives for the lifetime of the page. Do not add refetch logic.

### Status line

Add one status line under the START / RESET buttons in the existing text-only style, all caps, with a **reserved fixed height** so nothing moves when it changes. It shows, in priority order:

1. the error, with a `DISMISS` action (for `pause-limit`: `PAUSE LIMIT REACHED. RESET TO SAVE.`)
2. `PAUSED` while paused
3. the result after a reset: `SAVED 12M 04S`, or `UNDER 1M, SAVED BUT NOT COUNTED` when `counted` is false
4. nothing otherwise

Status must be readable without color.

## 5. `components/panel.tsx`

Make only this change: replace the local `PANEL_LIMITS` and `PanelSelection` with imports of `TIMER_LIMITS` and `TimerSelection` from the manager. Keep `PANEL_LIMITS` and `PanelSelection` exported as aliases so nothing else breaks. Remove the TODO.

## 6. Comments to output at the end of `timer.ts`

**Security Rules** for `users/{uid}/state/activeTimer`: owner only; `tagIds.size() <= 2`, `bookIds.size() <= 4`; `projectId` is a string when present; ids match `^TAG_` / `^BOOK_` / `^PRJ_`; `pauses` is a list with `size() <= 200`; `pausedAt` is a timestamp when present.
For sessions: `pauses` is a list with `size() <= 200`; `pausedSec` is an int >= 0; `counted == (durationSec >= 60)`; `abs((endedAt - startedAt) in seconds - (durationSec + pausedSec)) <= 2`; `endedAt >= startedAt`; `modifiedAt == request.time`. Note that the rules cannot verify `pausedSec` against the array contents, so that part is client-trusted.
The owner may update `lastUsedAt` on tags, books and projects, and `spentSec` on projects only by a non-negative increment.

**Indexes:** no new indexes. State that explicitly.

## Verification

Use the Firebase emulator if the project has it configured. Otherwise do not touch production data. List the manual steps and ask.

1. Start a timer, reload the page: it keeps running with the right elapsed time. Open a second tab: it shows the same timer.
2. Pause and resume several times: the clock freezes during each pause, and elapsed time excludes all of them. Reload while paused: it still shows frozen and `PAUSED`.
3. Reset after under 60 seconds: a session exists with `counted: false`, the project's `spentSec` is unchanged, and the status line explains it.
4. Reset after 60 seconds or more: `counted: true`, `spentSec` increases by `durationSec`, and `durationSec + pausedSec` matches the wall-clock span within 2 seconds. The saved `pauses` array matches what happened.
5. Reset while paused: the session ends at the pause start, and the open pause is not saved.
6. Selection: ticking in the `Panel` while idle, then START, stores it on the doc. Editing it while running updates the doc. More than 2 tags, 4 books or 1 project is rejected by the manager.
7. Reset immediately after START saves nothing (60 seconds). Show a headlessui dialog.
8. Unit-test the pure helpers (`normalizePauses` with overlaps, out-of-range and zero-length pauses; `computeSessionTimes`; `getElapsedSec`) if the project has a test runner.
9. Run typecheck, lint and build.

## Output

Report the files you created or changed, whether offline persistence is enabled, how `CtrlButton` handled `disabled`, and anything you could not do as specified.
