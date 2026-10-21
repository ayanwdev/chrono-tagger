---
target: app/books/page.tsx
depends-on:
  - lib/managers/book.ts
  - lib/ids.ts
---

# /books page

Create the `/books` page at `app/books/page.tsx` (Next.js App Router, `"use client"`), with sub-components in `app/books/_components/`.

## Stack

- TypeScript, React, Tailwind, `@headlessui/react` (v2). No other UI libraries.
- Data: `createBookManager(uid)` from `@/lib/managers/book`.
- Get `uid` from the existing auth state (the `useAuth()` hook or context).
- Create the manager with `useMemo` keyed on `uid`. If there is no `uid` yet, render the loading state. Never call the manager without a `uid`.

## Design language (CHR-TAG)

- Terminal-style monospace UI, near-black background, light text, all-caps labels.
- Flat rectangular elements: no rounded corners, no shadows.
- Buttons are dark gray fills with a muted bracketed shortcut hint, e.g. `ADD [CTRL+A]`.
- The active or selected item is an inverted light block (light background, dark text).
- Secondary text and 1px borders use muted gray.
- Reuse existing shared components and theme tokens (including the dark/light toggle) if they exist. Reuse `ConfirmDialog` from the tags page if present.
- Do not introduce new colors. Books have no color field.

## Layout

- Single column, no tabs.
- Toolbar row: `NEW [N]` button, search input, sort toggle (NAME / LAST USED).
- The list sits below the toolbar.

## Toolbar

- **Search:** text input with placeholder `SEARCH TITLE OR AUTHOR [/]`. Pressing `/` focuses it.
  - Debounce 250ms and pass the value as `search` to `listBooks`.
  - Show a `CLEAR` action when it has text.
- **Sort:** toggle between NAME and LAST USED. The selected option is an inverted block. Refetch via `listBooks({ sortBy, search })` when either value changes.
- Show the result count, e.g. `12 BOOKS` (or `3 OF 12` while searching).

## List rows

- Title (primary), authors joined with `, ` (muted).
- If the author line is too long, truncate to one line with an ellipsis and put the full list in a `title` attribute.
- Last used (relative time, or `NEVER`), right-aligned.
- EDIT and DELETE actions.
- Clicking a row opens the edit dialog. The action buttons must not trigger it twice.

## Book form

A headlessui `Dialog` + `Transition`, used for both create and edit.

- **Name:** text input, max 64 characters, live character counter.
- **Authors:** a dynamic list of text inputs, 1 to 10 items, each max 64 characters.
  - Starts with one empty row on create.
  - `ADD AUTHOR [ENTER]`: pressing Enter in an author input adds a new row below and focuses it. The button does the same. Disable it at 10 rows and show `10/10`.
  - Each row has a `REMOVE` action. Hide it when only one row remains.
  - Backspace in an empty row removes it and focuses the previous one (unless it is the only row).
  - Show a live counter, e.g. `AUTHORS 3/10`.
  - Empty rows are ignored on submit. Case-insensitive duplicates show an inline warning, `DUPLICATE AUTHOR WILL BE MERGED`, since the manager drops them.
  - If no non-empty author remains, show the validation error under the field.
- **Buttons:** `SAVE [CTRL+ENTER]` and `CANCEL [ESC]`.
- On edit, prefill with the current values. Disable `SAVE` until something changed.

## Delete

- Confirm with a headlessui `Dialog`. Soft delete via the manager.
- The text must state that past sessions that used this book are kept.

## State and errors

- **Loading:** text-only indicator in the existing style (`LOADING...`), no spinners.
- **Empty (no books):** `NO BOOKS YET. PRESS [N] TO ADD ONE.`
- **Empty (search with no results):** `NO MATCHES FOR "<query>".` with a `CLEAR SEARCH` action.
- **Errors:** catch `BookError` from the manager.
  - If `error.field` is set, show the message under that field.
  - Otherwise show a banner at the top of the dialog (or the page, for list-load errors) with a RETRY action.
- **Submitting:** disable submit and show `SAVING...` while a request is in flight. Prevent double submits.
- **After success:** after a successful create, edit or delete, refetch the list and close the dialog. No optimistic updates.
- **Stale responses:** ignore results from an older request if a newer one has started (search typing, sort toggling), so an earlier response never overwrites a later one.

## Keyboard and accessibility

- Global shortcuts: `[N]` new, `[/]` focus search. Ignore them while typing in an input or while a dialog is open.
- Dialogs trap focus and close on ESC. Return focus to the trigger on close.
- Every interactive element is keyboard reachable, with a visible focus style (inverted block or 1px light outline).
- The authors list is a labeled group. Announce add and remove actions with an `aria-live` region.
- Rows are reachable by Tab, and `Enter` on a focused row opens edit.
- Contrast must stay readable on both themes. Do not rely on color alone.

## Deliverables

- `app/books/page.tsx`.
- Components: `BookList`, `BookForm`, `AuthorsInput`, `ConfirmDialog` (reuse if present).
- A small `useBooksData(uid)` hook that owns loading, error, filters and refetch state.
- Do not modify the manager file. If the manager lacks something the UI needs, list it at the end instead of working around it.
