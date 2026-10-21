---
target: app/projects/page.tsx
depends-on:
  - lib/managers/project.ts
  - lib/colors.ts
  - lib/ids.ts
---

# /projects page

Create the `/projects` page at `app/projects/page.tsx` (Next.js App Router, `"use client"`), with sub-components in `app/projects/_components/`.

## Stack

- TypeScript, React, Tailwind, `@headlessui/react` (v2). No other UI libraries.
- Data: `createProjectManager(uid, timezone)` from `@/lib/managers/project`.
- Get `uid` and `timezone` from the existing auth/user state (`useAuth()` and the user profile doc).
- Create the manager with `useMemo` keyed on `[uid, timezone]`, so a timezone change recreates it and refetches. If either value is missing, render the loading state. Never call the manager without them.
- Use the manager's pure helpers (`projectProgress`, `isOverdue`, `wasCompletedLate`). Do not reimplement them in the UI.

## Design language (CHR-TAG)

- Terminal-style monospace UI, near-black background, light text, all-caps labels.
- Flat rectangular elements: no rounded corners, no shadows.
- Buttons are dark gray fills with a muted bracketed shortcut hint, e.g. `ADD [CTRL+A]`.
- The active or selected item is an inverted light block (light background, dark text).
- Secondary text and 1px borders use muted gray.
- Progress bars are thin, flat and square, like the daily-goal bar in the status bar.
- Reuse existing shared components and theme tokens (including the dark/light toggle). Reuse `ColorPicker` and `ConfirmDialog` from the tags page if present.
- Do not introduce new colors beyond the user-chosen project colors.
- Status (overdue, over budget, late) must always be shown with text or an inverted badge, never color alone.

## Layout

- Single column, no tabs.
- Toolbar row: `NEW [N]` button, status filter, sort toggle, result count.
- The list sits below the toolbar.

## Toolbar

- **Status filter:** ACTIVE / OVERDUE / COMPLETED / ALL. Selected is an inverted block. Switch with `[1]` to `[4]`. Default: ACTIVE.
- **Sort:** DEADLINE / NAME / LAST USED, plus COMPLETED, which is only shown while the status is COMPLETED.
  - Defaults: DEADLINE, or COMPLETED when the status is COMPLETED.
  - If the user switches away from COMPLETED while COMPLETED sort is selected, fall back to DEADLINE.
- Call `listProjects({ status, sortBy })` and refetch when either changes.
- Show the count, e.g. `7 PROJECTS`.

## List rows

Each row shows:

- **Swatch:** square color swatch. If the project has no color, show an empty outlined square so rows stay aligned.
- **Name** (primary).
- **Deadline label,** computed in the user's timezone:
  - `DUE TODAY`, `DUE IN 3D`, or `OVERDUE 2D`. Overdue is an inverted badge.
  - For completed projects: `DONE <date>`, plus a `LATE` badge when `wasCompletedLate` is true.
  - Also show the raw date (`2026-11-04`) in muted text.
- **Progress:**
  - With an estimate: a thin bar, text `2H 10M / 5H` and `43%`. When over budget, the bar is full, the text reads `OVER BY 1H 20M`, and an `OVER` badge appears. Never cap the displayed percent at 100.
  - Without an estimate: just the spent time, `2H 10M SPENT`, and no bar.
- **Last used:** relative time, or `NEVER`, right-aligned and muted.
- **Actions:** `DONE` (or `REOPEN` when complete), EDIT, DELETE.
  - DONE and REOPEN call `setProjectComplete` directly, with no confirmation, and refetch.
- Completed rows are visually quieter (muted text) but stay readable.
- Clicking a row opens the edit dialog. Action buttons must not trigger it twice.

Time format: `2H 30M`, `45M`, `0M`. Use hours without days. Always derive it from integer seconds.

## Project form

A headlessui `Dialog` + `Transition`, used for both create and edit.

- **Name:** text input, max 64 characters, live character counter.
- **Deadline:** required. Native `<input type="date">` styled to match, with `color-scheme` set for the current theme.
  - The value is the `YYYY-MM-DD` string the manager stores. Never convert it to a `Date` or Timestamp.
  - On create, set `min` to today in the user's timezone and default the value to today.
  - On edit, no `min` while the deadline is unchanged. If the user changes it, it must not be in the past.
- **Estimate:** optional single text input (`DurationInput`) accepting `2h30m`, `90m`, `1.5h` or `2:30`.
  - Show a live parsed preview, e.g. `= 2H 30M`, or an inline error for invalid input.
  - Empty means no estimate. Max 10,000 hours.
  - Convert to integer seconds before calling the manager.
  - On edit, clearing the field sends `estimateSec: null` to remove it.
- **Color:** optional. Uses the shared `ColorPicker` (preset swatches, hex input and a CLEAR option). On edit, CLEAR sends `color: null`.
- **Buttons:** `SAVE [CTRL+ENTER]` and `CANCEL [ESC]`.
- On edit, prefill with the current values. Disable `SAVE` until something changed.
- The form never edits `spentSec`, `lastUsedAt`, `complete` or `completedAt`.
- Show read-only context on edit: `SPENT 2H 10M` and `LAST USED <relative>`.

## Delete

- Confirm with a headlessui `Dialog`. Soft delete via the manager.
- The text must state that logged time and past sessions are kept, and that the project will no longer appear in lists or the timer picker.

## State and errors

- **Loading:** text-only indicator in the existing style (`LOADING...`), no spinners.
- **Empty states** (by status):
  - ACTIVE: `NO ACTIVE PROJECTS. PRESS [N] TO CREATE ONE.`
  - OVERDUE: `NOTHING OVERDUE.`
  - COMPLETED: `NO COMPLETED PROJECTS YET.`
  - ALL: `NO PROJECTS YET. PRESS [N] TO CREATE ONE.`
- **Errors:** catch `ProjectError` from the manager.
  - If `error.field` is set, show the message under that field.
  - Otherwise show a banner at the top of the dialog (or the page, for list-load errors) with a RETRY action.
- **Submitting:** disable submit and show `SAVING...` while a request is in flight. Prevent double submits. DONE and REOPEN also disable their button while pending.
- **After success:** after a successful create, edit, complete, reopen or delete, refetch the list and close any dialog. No optimistic updates.
- **Stale responses:** ignore results from an older request if a newer one has started, so toggling the filters quickly never shows out-of-order data.
- **Status change after an action:** a project that was just completed disappears from ACTIVE after the refetch. This is expected, so do not add special handling.

## Keyboard and accessibility

- Global shortcuts: `[N]` new, `[1]` to `[4]` status filter. Ignore them while typing in an input or while a dialog is open.
- Dialogs trap focus and close on ESC. Return focus to the trigger on close.
- Every interactive element is keyboard reachable, with a visible focus style (inverted block or 1px light outline).
- Rows are reachable by Tab, and `Enter` on a focused row opens edit.
- Progress bars use `role="progressbar"` with `aria-valuenow`, `aria-valuemin` and `aria-valuemax`, plus a text label. Swatches need `aria-label`s.
- Announce DONE, REOPEN and delete results in an `aria-live` region.
- Contrast must stay readable on both themes. Do not rely on color alone.

## Deliverables

- `app/projects/page.tsx`.
- Components: `ProjectList`, `ProjectForm`, `DurationInput`, `DeadlineLabel`, `ProgressBar`, `ColorPicker` and `ConfirmDialog` (reuse the last two if present).
- Small pure helpers in `lib/format.ts` (or reuse existing ones): `formatDuration(sec)`, `parseDuration(input): number | null`, `relativeDays(deadline, timezone)`.
- A small `useProjectsData(uid, timezone)` hook that owns loading, error, filters and refetch state.
- Do not modify the manager file. If the manager lacks something the UI needs, list it at the end instead of working around it.
