---
target:
  - app/goals/page.tsx
  - app/goals/_components/ (goal-form, goal-list, goal-item-select)
  - components/progress-bar.tsx (new, shared)
  - components/goal-progress-provider.tsx (new)
  - components/daily-goal.tsx (edit)
  - app/layout.tsx (mount the provider, bottom padding)
  - lib/hooks/use-goal-progress.ts (small change)
  - lib/hooks/use-item-lookups.ts (new, shared)
  - lib/managers/goal.ts (one small extension)
  - lib/format.ts
depends-on:
  - lib/managers/goal.ts, lib/goal-utils.ts, lib/hooks/use-goal-progress.ts (the goal manager prompt)
  - components/content/* (the content components refactor)
---

# /goals page and the daily goal footer

Build the `/goals` page on the shared content components, and connect the fixed footer `components/daily-goal.tsx` to the primary goal's live progress. **Streaks are out of scope.** A separate streak manager will be built later, so do not compute, show or edit streaks anywhere.

This prompt assumes the goal manager prompt and the content components refactor are implemented. If `lib/managers/goal.ts`, `lib/hooks/use-goal-progress.ts` or `components/content/` do not exist, stop and report.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `components/daily-goal.tsx`, `app/layout.tsx` (find where `DailyGoal` is rendered, or where it should be: the authenticated app layout, not login or register), and the auth/profile provider that supplies `uid`, `timezone` and `weekStart`.
3. Read `lib/managers/goal.ts`, `lib/goal-utils.ts`, `lib/hooks/use-goal-progress.ts`, `components/content/*`, `components/dropdown.tsx`, `components/shortcut`, the `KbdShortcuts` component, and `lib/format.ts`.
4. Read `app/projects/` (its page-local `ProgressBar`, `DurationInput`, forms and delete flow), and the tags page for the form and `ConfirmDialog` pattern.
5. List what you will change before changing it.

## Rules

1. Dropdowns use `components/dropdown.tsx`. Buttons use the headlessui `Button`, inputs use `Input` in `Field` / `Label`, and prefer headlessui over native elements everywhere. Navigation uses Next `Link`.
2. Dropdown indicators use `components/icons/down`. Shortcuts are shown with `components/shortcut` and registered through `KbdShortcuts`, never hardcoded.
3. Active and selected dropdown items never change background (check mark for selected, 1px outline for highlighted).
4. Design language: terminal-style monospace, all caps in the UI, flat rectangles, no rounded corners, no shadows, theme tokens including dark/light. No new colors.
5. Do not touch streak code, and do not modify the session, tag, book, category or project managers.

## 1. `components/progress-bar.tsx` (shared, this is the footer's `fixme`)

```ts
type ProgressBarProps = {
  value: number; // e.g. spent seconds
  max: number; // e.g. target seconds
  label: string; // accessible name, e.g. "Daily goal"
  valueText?: string; // e.g. "2.7 hours of 6 hours"
  size?: "sm" | "md"; // h-1.5 | h-2.5, default sm
  variant?: "solid" | "outline"; // solid = footer look (filled track), outline = projects look (1px bordered track)
  loading?: boolean;
  className?: string;
};
```

- The fill width is `clamp(value / max, 0, 1) * 100%`. When `max <= 0` or `loading`, the fill is empty. The bar never shows more than 100%, even when value is over max, so show the real percent as text next to it.
- A `div` with `role="progressbar"`, `aria-label`, `aria-valuemin={0}`, `aria-valuemax={max}`, `aria-valuenow={Math.min(value, max)}` and `aria-valuetext={valueText}`. While `loading`, set `aria-busy` and leave out `aria-valuenow`.
- Flat and square: no rounded corners and no shadows. `solid` uses the footer's colors (track `bg-zinc-800`, fill `bg-slate-100`), mapped to theme tokens if equivalents exist. `outline` copies the projects page's current bar exactly.
- Animate only the width, with `motion-safe:transition-[width]`.
- Replace the projects page's local `ProgressBar` with this one, using `variant="outline"` and keeping its appearance and the text around it. Delete the old file. If the swap cannot match the current look, keep the old one and report why.

## 2. `components/goal-progress-provider.tsx`

- `"use client"`. `GoalProgressProvider` calls `useGoalProgress()` **once** and shares the result through context. Export `useGoals()` returning that value, and throw a clear error if it is used outside the provider.
- Mount it in `app/layout.tsx` inside the auth/profile provider and above everything that uses it. Both `DailyGoal` and `/goals` read from it, so there is only one set of Firestore listeners. The hook already stays in `loading` until `uid`, `timezone` and `weekStart` exist, and must not subscribe on login or register routes.
- Update the comment in `use-goal-progress.ts` that says "one instance per page" to say the provider owns the single instance.
- **Streak history stays off:** add an option `useGoalProgress({ streak?: boolean })`, **default `false`**. When false, do not run the 90-day history query and do not return streak fields (or return them as `null`). Leave the streak logic in place for the streak manager to turn on later. The provider does not pass `streak`.

## 3. `components/daily-goal.tsx`

`"use client"`. Keep the existing footer markup, grid and classes. Replace only the hardcoded numbers and the bar. Read the primary goal from `useGoals()` (`primary?.progress`).

- Left: `DAILY GOAL {percent}%`. Percent is `progress.percent` and is not capped (`120%` is fine).
- Middle row: left value, `ProgressBar` (`solid`, `sm`, `label="Daily goal"`, `valueText` such as `2.7 hours of 6 hours`, `value={spentSec}`, `max={targetSec}`) with `className="flex-1"`, right value.
- Values use a new `formatHoursShort(sec)` in `lib/format.ts`: under 3600 seconds gives `{floor(sec/60)}m`, otherwise hours rounded to one decimal with `.0` removed (`2.7h`, `6h`). Keep the lowercase unit style the footer already uses. Add unit tests if the project has a runner.
- **States**, all with the same layout so the footer never changes height:
  - `loading`: `DAILY GOAL --%`, `--`, an empty bar (`loading`), `--`.
  - `error`: `DAILY GOAL UNAVAILABLE` and an empty bar.
  - no primary goal: left `NO DAILY GOAL`, and in the middle a Next `Link` to `/goals` reading `SET ONE`, centered.
  - ready: as above.
- **Leave the streak span exactly as it is** (the placeholder `STREAK 7d (GOAL 30d)`) and add a `// TODO(streak manager)` comment. Do not connect it to anything.
- Check that page content is not hidden behind the fixed footer. It is two rows tall on mobile. Add bottom padding in the layout's main container if it is missing.

## 4. `lib/hooks/use-item-lookups.ts` (shared)

`useItemLookups({ tags?, books?, categories?, projects? })`: each flag loads one list once (`listTags()`, `listBooks()`, `listCategories()`, `listProjects({ status: "all" })`) and returns id to `{ name, color? }` maps, plus `status`. Ids missing from a map mean soft-deleted, and the UI shows `DELETED`. A failed list must not crash the page: it sets `status: "error"` for that list and the UI falls back to `?`. This page loads tags, books and categories.

## 5. `/goals` page (`app/goals/page.tsx`)

Built exactly like the other list pages: `ContentHeader` over a `ContentList` of `ContentRow`s. Goals come live from `useGoals()`, so after a write the listener updates the list. There is no manual refetch.

**Header (`ContentHeader`)**

- New: `NEW [N]`, opens the goal form.
- Count: `3 GOALS` (`1 GOAL`), `shown of total` while searching or filtering.
- Search: matches the goal's label (name, or the auto label), the period word, and the names of its tags, categories and books. Client-side, case-insensitive and unicode-aware. Per-page state, as on the other pages.
- Filter (`ContentFilter`, label `PERIOD`): ALL, PRIMARY, DAILY, WEEKLY, MONTHLY.
- Sort (`ContentSort`): PERIOD (default: primary, daily, weekly, monthly, then oldest first), PROGRESS (percent descending, ties by period order), NAME (`localeCompare` on the label).

**Rows (`ContentRow`)**

- `color`: none (the empty outlined square keeps the alignment).
- `title`: the goal's `name`, or `autoGoalLabel(goal, itemNames)`.
- `subtitle`: a `ContentBadge` for the period (`DAILY`, `WEEKLY`, `MONTHLY`, and an inverted `PRIMARY`), then muted text `[tags: MATHS, READING] [categories: LEARNING] [books: SYNTAX 4E]`, showing only the groups that have items, truncated with the full text in a `title` attribute. For the primary goal, show `COUNTS ALL TRACKED TIME`. An id missing from the lookups shows `DELETED`.
- `details`: the shared `ProgressBar` (`outline`, full width) with text under it: `1H 20M / 2H` on the left and the percent on the right (not capped). Use the existing duration formatter.
- `trailing`: `MET` when `progress.met`, otherwise `{remaining} LEFT` (e.g. `40M LEFT`).
- Manage items: Edit, Delete. Row click opens Edit.
- States via `ContentList`: `LOADING...`, the error banner with `RETRY` (`retry()` from the hook), `NO GOALS YET. PRESS [N] TO CREATE ONE.`, and the no-matches message.

**Goal form** (headlessui `Dialog` + `Transition`, create and edit)

- **Period:** a headlessui `RadioGroup`, selected option as an inverted block, a 2x2 grid on mobile. Options PRIMARY, DAILY, WEEKLY, MONTHLY. On create, default to PRIMARY if no primary goal exists, otherwise DAILY. Disable PRIMARY on create when one already exists. On edit, the primary goal's period is fixed and shown read-only, and other goals cannot switch to PRIMARY.
- **Target:** the shared `DurationInput` (accepts `2h30m`, `90m`, `1.5h`, `2:30`, with a live preview). Required. Show the limit for the period muted, e.g. `MAX 24H` for daily, `MAX 168H` for weekly and `MAX 744H` for monthly. Convert to integer seconds. If `DurationInput` is page-local in `app/projects/_components/`, move it to `components/` and update the projects import.
- **Name:** optional text input, max 32 characters with a live counter. The placeholder is the live auto label preview.
- **Filters** (hidden for PRIMARY, where a muted line says `COUNTS ALL TRACKED TIME`): three fields, TAGS, CATEGORIES, BOOKS, each a multi-select dropdown (headlessui `Listbox multiple`, via `components/dropdown.tsx`, extended minimally to support `multiple` if it does not). At most 2 per field: once 2 are selected, the unselected options in that field are disabled, as in the timer panel. The trigger shows the selected names joined by `, ` or `NONE`. Selected options get a check mark with no background change. A selected item that has since been soft-deleted shows as a selected `DELETED` option so it can still be removed. Sources are the non-deleted lists from `useItemLookups`.
- Under the filters, a muted explanation: `MATCHES SESSIONS WITH ANY SELECTED ITEM OF A TYPE, AND ALL TYPES YOU FILL IN.`
- Buttons: `SAVE [CTRL+ENTER]` and `CANCEL [ESC]`. On edit, `SAVE` is disabled until something changed.
- **Saving:** PRIMARY calls `setPrimaryGoal({ targetSec, name })`. Other goals call `createGoal` or `updateGoal`. No streak field is sent, and an existing `streakTargetDays` is never touched. If `setPrimaryGoal` cannot clear a name (omitted means untouched), extend it so `name: null` removes the field with `deleteField()`, and report that change.
- **Errors:** catch `GoalError`. If `error.field` is set, show the message under that field. Otherwise show a banner in the dialog (this covers `goal-limit`, `duplicate-goal` and network errors). Disable submit and show `SAVING...` while in flight, and prevent double submits.
- **Validation before submit:** a target is present and within the period's limits, and non-primary goals have at least one filter (`PICK AT LEAST ONE TAG, CATEGORY OR BOOK`).

**Delete:** `ConfirmDialog` and `deleteGoal`. For the primary goal the text says the daily goal is removed and the footer will show no goal. For others it says sessions are not affected.

## Responsive and accessibility

- Mobile first (375px, then `md:`). The form dialog is full width on mobile with a pinned footer. Inputs are at least 44px tall and 16px font. No horizontal scroll from 320px up.
- Dialogs trap focus, close on ESC, and return focus to the trigger. Every control is keyboard reachable and has a visible focus style.
- `ProgressBar` has the ARIA roles above, and the percent and remaining time are always shown as text too. Status is never color alone.

## Verification

1. Run typecheck, lint and build.
2. With the emulator or a dev project, check at 375px and 1280px:
   - Create the primary goal on `/goals`. The footer changes from `NO DAILY GOAL` to the real numbers without a reload.
   - Create a daily goal with a tag. Use the timer to log a session with that tag for over a minute. Both the footer and the goal's row update live, without a refresh. Sessions under a minute change nothing.
   - Edit and delete goals, including the primary. Check the duplicate and 20-goal errors, and a missing-filter validation message.
   - The footer shows the loading, error, no-goal and ready states with no height change, and no page content is hidden behind it at 375px.
   - The projects page looks the same after the `ProgressBar` and `DurationInput` moves.
   - The streak text is unchanged, and no streak or history queries run (check the network tab or the emulator log).
3. Unit-test `formatHoursShort` (`59s`, `3599s`, `3600s`, `9720s`, `21600s`) if the project has a runner.

## Output

Report the files you created, changed, moved and deleted, the `setPrimaryGoal` change if you made one, how `dropdown.tsx` was extended for `multiple`, and anything you could not do as specified.
