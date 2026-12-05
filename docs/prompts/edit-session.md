---
target:
  - components/stats/ (moved from app/stats/_components/)
  - components/stats/stats-session-entry.tsx (replaces SessionRow)
  - components/content/content-form/session-form.tsx (new)
  - components/content/content-form/content-form-date-time.tsx (new)
  - components/content/content-header.tsx (small extension: several filters)
  - components/content/content-row.tsx (small extension: hideColor)
  - components/content/content-form/content-form-input.tsx, content-form-date-picker.tsx (small extensions)
  - lib/stats-range.ts, lib/zoned-time.ts, lib/time-of-day.ts (new, pure)
  - app/stats/page.tsx
depends-on:
  - components/content/* (content components refactor)
  - components/content/content-form/* (content form refactor)
  - lib/managers/session.ts (createSession, updateSession, deleteSession, subscribeSessions)
  - lib/hooks/use-item-lookups.ts
---

# Stats LOG tab: header, editable entries, session form, tab keybinds

Four things:

1. Move everything in `app/stats/_components/` to `components/stats/`.
2. Fix the stats tab keybinds: `[1]` for DASHBOARD and `[2]` for LOG currently do nothing.
3. On the LOG tab, add a `ContentHeader` (search, filters, and a NEW button for custom session entries).
4. Make every session a clickable `StatsSessionEntry` that opens a `ContentForm` titled `EDIT SESSION`.

If a file listed under `depends-on` does not exist, stop and report. Do not recreate it.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `app/stats/page.tsx` and everything in `app/stats/_components/` (the tabs, `SessionRow`, `use-stats-data.ts`, any dashboard pieces).
3. Read `components/content/*` (`ContentHeader`, `ContentRow`, `ContentList`, `ContentManageButton`, `ContentFilter`), `components/content/content-form/*` (base, fields, an existing entity form such as `project-form.tsx`), `lib/managers/session.ts`, `lib/session-utils.ts`, `lib/goal-utils.ts` (`zonedDayKey`, `addDaysToKey`, `startOfZonedDay`), `lib/hooks/use-item-lookups.ts`, `components/shortcut`, `KbdShortcuts`, and `app/tags/page.tsx` (where the `1`/`2` tab keys work).
4. List what you will change before changing it.

## Rules

1. Dropdowns use `components/dropdown.tsx`. Buttons use the headlessui `Button`, inputs use `Input` / `Textarea` in `Field` / `Label`, and prefer headlessui over native elements. Dropdown indicators use `components/icons/down`.
2. Shortcuts are shown with `components/shortcut` and registered through `KbdShortcuts`. Never write raw `keydown` listeners or hardcode hint text.
3. Active and selected dropdown items never change background (check mark and 1px outline).
4. Design language: terminal-style monospace, all caps in the UI, flat rectangles, no rounded corners, no shadows, theme tokens including dark/light, and no new colors beyond user-chosen item colors.
5. Nothing under `components/` may import from `app/`.
6. Do not modify the managers. If one lacks something you need, list it in the report.

## 1. Move the stats components

- Use `git mv` to move every file from `app/stats/_components/` to `components/stats/`, kebab-case file names, and update every import. Delete the old folder. `app/stats/page.tsx` stays where it is.
- Rename `SessionRow` to `StatsSessionEntry` (`components/stats/stats-session-entry.tsx`). Do not leave a `session-row` file behind.
- Dashboard pieces and their behavior stay exactly as they are.

## 2. Fix the `[1]` / `[2]` tab keybinds

Find the **root cause** and fix it, then report what it was. Compare with `/tags`, where the same keys work. The usual causes, to check in this order:

- The headlessui tab group is uncontrolled, so a shortcut handler cannot change the tab.
- The shortcuts are registered inside a `TabPanel` (panels unmount when inactive, so the handler disappears), or the hint is displayed with `Shortcut` but nothing registers the key.
- A dialog, input-focus or scope rule in `KbdShortcuts` swallows digit keys.

The fix:

- Make the tab group controlled (`selectedIndex` and `onChange`, with page state).
- Register `1` (DASHBOARD) and `2` (LOG) at the **page level** through `KbdShortcuts`, not inside the panels.
- Show the hints in the tab labels with `Shortcut` (`DASHBOARD [1]`, `LOG [2]`).
- The keys must not fire while typing in an input (the LOG search) or while a dialog is open (the session form).
- The LOG filters must **not** use digit shortcuts on their options, so nothing collides.

## 3. LOG tab data

Replace the cursor pagination with a **live range subscription** and in-memory filtering, so search and filters cover every session in the range.

- **Range window** (pure, `lib/stats-range.ts`, in the user's timezone, reusing the `goal-utils` helpers): `rangeToWindow(range, now, timezone): { from: Date; to?: Date }` for `LAST_7D` (7 local days including today), `LAST_30D` (default), `THIS_MONTH`, `THIS_YEAR`, `ALL` (from `new Date(0)`).
- **Data:** `subscribeSessions({ from, to })` from the session manager (add it only if it is missing, as in the goal manager prompt: the same query as `listSessions`, `onSnapshot`, `limit(2000)`, converted with `toSession`). It re-subscribes when the range changes and unsubscribes on unmount. Because it is live, sessions saved by the timer or edited in the form appear without a refetch.
- If 2000 documents come back, show a muted banner: `SHOWING THE NEWEST 2000 SESSIONS IN THIS RANGE`.
- **Names:** use `useItemLookups({ tags: true, books: true, projects: true })`. Delete the stats-specific lookup code. Ids missing from a map show `DELETED`, and a failed lookup shows `?`.
- **Client-side filtering and paging:** apply SHOW and search to the loaded sessions, newest first, render 50 at a time, and add a headlessui `Button` `LOAD MORE` that reveals 50 more. Keep the list height stable when more rows appear.
- Keep or delete the old `listSessions` cursor code depending on whether the dashboard still uses it.

## 4. LOG header (`ContentHeader`)

Compose `ContentHeader` above a `ContentList`:

- **New:** `NEW [N]` opens the session form in create mode.
- **Count:** `ContentCount` with `SESSION` / `SESSIONS` (`3 OF 40 SESSIONS` while searching or filtering).
- **Search:** `ContentSearch`, matching the names of attached tags, books and projects, the note, and the date label (`OCT 20`, `2026-10-20`). Case-insensitive and unicode-aware.
- **Filters** (two dropdowns): `RANGE` (LAST 7D, LAST 30D, THIS MONTH, THIS YEAR, ALL TIME) and `SHOW` (ALL, COUNTED, NOT COUNTED). Extend `ContentHeader` minimally to accept `filters?: ContentFilterProps[]`, rendered in order (one grid column each on mobile). Keep the existing `filter` prop working for the other pages.
- Only the active tab may register `/` and `N`. Panels unmount when inactive, so keep the header inside the LOG panel.
- `ContentList` states: `LOADING...`, the error banner with `RETRY`, `NO SESSIONS IN THIS RANGE.`, and the no-matches message with `CLEAR SEARCH`.

## 5. `StatsSessionEntry`

`StatsSessionEntry` wraps `ContentRow`, which gives the click, the `MANAGE` button, the fixed columns and the responsive layout. Add `hideColor?: boolean` to `ContentRow` (omits the swatch column) and use it here.

```ts
type StatsSessionEntryProps = {
  session: Session;
  lookups: ItemLookups;
  timezone: string;
  onEdit: () => void;
  onDelete: () => void;
};
```

Mapping (keep the content from the old `SessionRow`):

- `title`: the duration (`1H 23M`, from `durationSec`, using the existing duration formatter).
- `subtitle`: the date and time range in the user's timezone (`OCT 20 · 10:45 AM – 12:08 PM`, with both dates if it crosses midnight, and the year when not current), plus badges: `NOT COUNTED` when `counted` is false and a muted `PAUSED 12M` when `pausedSec > 0`.
- `details`: the group lines in this order, each shown only when it has items: `[project]`, `[tags]`, `[books]`, with a 12px color box (empty outlined square when no color) and the name per item, truncating per item. Show `UNTAGGED` muted when there are none. Missing ids show `DELETED`.
- `onOpen` calls `onEdit`. `manage` items: **Edit** (`onEdit`) and **Delete** (`onDelete`).
- Wrap in `React.memo`.

## 6. The session form

`components/content/content-form/session-form.tsx`, built on `ContentFormBase` like the other entity forms.

```ts
type SessionFormProps = {
  open: boolean;
  onClose: () => void;
  session?: Session | null; /* null or undefined = create */
};
```

- Title: `EDIT SESSION` when editing, `NEW SESSION` when creating.
- Build `createSessionManager(uid, timezone)` with `useMemo`, using `uid`, `timezone` and `weekStart` from the same auth/profile state as the other forms.
- **Fields, in order:**
  1. `START` and 2. `END`: `ContentFormDateTime`. Create defaults: `END` is now rounded down to the minute and `START` is one hour before.
  2. `PROJECTS` (max 2), 4. `BOOKS` (max 4), 5. `TAGS` (max 2): `ContentFormDropdown multiple` with `max`, options from the non-deleted lists (`listTags()`, `listBooks()`, `listProjects({ status: "all" })`), and the unselected options disabled once the max is reached. A selected item that has since been soft-deleted shows as a selected `DELETED` option so it can be removed.
  3. `NOTE`: optional, `ContentFormInput` with `multiline`, max 500, `showCharLimit`.
- **Info line** (`ContentFormBase`'s `info` slot, live): `DURATION 1H 10M  PAUSED 12M  COUNTED` or `NOT COUNTED (UNDER 1M)`. Compute it with the same pure helpers the manager uses (`computeSessionTimes` and `isCounted` from `lib/session-utils`, with the session's pauses clamped to the new range), so the preview matches what is stored. For a session with pauses add a muted line: `PAUSES OUTSIDE THE NEW TIME RANGE ARE DROPPED.`
- **Validation** (before submit, using `checkSessionTimes`): `END` after `START`, not more than 5 minutes in the future, a span of at most 24 hours, and a duration of at least 1 second. Show the messages under `START` / `END`.
- **Save:** create calls `createSession({ startedAt, endedAt, tagIds, bookIds, projectIds, note })`. Edit calls `updateSession(id, patch)` with **only the changed fields** (`note: null` clears it). `SAVE` is disabled until something changed. Catch `SessionError` and map `error.field` (`startedAt`, `endedAt`, `tagIds`, `bookIds`, `projectIds`, `note`) to the matching field. Anything else (`pauses`, `item-not-found`, network) goes to the banner. No refetch is needed, since the live subscription updates the list.
- Overlapping sessions are allowed (known limitation, state it in a comment).

### New and extended fields (`components/content/content-form/`)

- **`ContentFormDateTime`**: `{ label; value: Date | null; onChange(date | null); timezone; weekStart; maxDay?: string; error? }`. A `ContentFormDatePicker` for the day plus a time-of-day text input (headlessui `Input`) side by side on `md:` and stacked on mobile. The time input accepts `22:45`, `10:45 pm`, `10pm` and `1045`, and shows a muted live preview `= 10:45 PM`, or an inline error. The value is a `Date` built from the wall-clock day and time in the **user's timezone**.
- Add `max?: string` (a day key) to `ContentFormDatePicker`, so a session cannot start on a future day.
- Add `multiline?: boolean` to `ContentFormInput` (headlessui `Textarea`, 3 rows, same counter and error handling).

## 7. Delete

The `Delete` menu item opens the shared `ConfirmDialog`: `THE SESSION IS REMOVED FROM YOUR LOG AND STATS. TIME COUNTED ON ITS PROJECTS IS SUBTRACTED.` Then call `deleteSession(id)`, show the busy state, and show the error banner on failure. The list updates through the subscription.

## 8. Pure helpers and tests

- `lib/zoned-time.ts`: `zonedWallTimeToDate(dayKey, hour, minute, timezone): Date`. It must be DST safe: take the offset at the guessed instant and re-check it. An ambiguous time (autumn) picks the earlier instant, and a nonexistent time (spring) moves forward to the first valid minute. Reuse the offset logic from `goal-utils` instead of duplicating it.
- `lib/time-of-day.ts`: `parseTimeOfDay(input): { hour; minute } | null` and `formatTimeOfDay`.
- `lib/stats-range.ts`: `rangeToWindow` (above).
- Search matching as a pure function (`sessionMatchesQuery`).
- If the project has a test runner, unit-test: `parseTimeOfDay` (the formats above, invalid input, `12am` and `12pm`), `zonedWallTimeToDate` for `Asia/Dhaka` and for `America/New_York` around 8 March and 1 November 2026, `rangeToWindow` for every range, and `sessionMatchesQuery`.

## Responsive and accessibility

- Mobile first (375px, then `md:`). No horizontal scroll from 320px up. Form inputs are at least 44px tall and 16px font.
- Dialogs trap focus, close on ESC and return focus to the row or the NEW button.
- Entries are keyboard reachable: Enter on the row opens the form, and `MANAGE` is its own tab stop.
- Status (NOT COUNTED, PAUSED, DELETED) is always text, never color alone.

## Verification

1. Run typecheck, lint and build. Confirm `app/stats/_components/` is gone and nothing under `components/` imports from `app/`.
2. Keys: `1` and `2` switch tabs from both tabs. They do not fire while typing in the search or while the form is open. `/` and `N` work only on LOG.
3. Header: search finds sessions by tag, book and project names and by note and date. Changing RANGE re-subscribes and changes the count. SHOW filters counted state. `LOAD MORE` appends 50 rows without a jump. The filters collapse cleanly at 375px.
4. Entries: clicking a row opens `EDIT SESSION`, prefilled. Edit times across midnight, then change the duration across 60 seconds (the info line and the badge flip, and the project's `spentSec` follows). Change tags and books. Delete one and check the project total drops.
5. NEW SESSION: the defaults are sensible, and the entry appears at the right place immediately. Check the validation messages: end before start, in the future, longer than 24 hours.
6. The timer still works: stop a session and see it appear in the log live.

## Output

Report the root cause of the keybind bug, the files moved, created and deleted, every extension you made to `ContentHeader`, `ContentRow` and the content-form components, and anything you could not do as specified.
