---
target: app/tags/page.tsx
depends-on:
  - lib/managers/tag.ts
  - lib/managers/category.ts
  - lib/ids.ts
---

# /tags page

Create the `/tags` page at `app/tags/page.tsx` (Next.js App Router, `"use client"`), with sub-components in `app/tags/_components/`.

## Stack

- TypeScript, React, Tailwind, `@headlessui/react` (v2). No other UI libraries.
- Data: `createTagManager(uid)` from `@/lib/managers/tag` and `createCategoryManager(uid)` from `@/lib/managers/category`.
- Get `uid` from the existing auth state (the `useAuth()` hook or context).
- Create the managers with `useMemo` keyed on `uid`. If there is no `uid` yet, render the loading state. Never call a manager without a `uid`.

## Design language (CHR-TAG)

- Terminal-style monospace UI, near-black background, light text, all-caps labels.
- Flat rectangular elements: no rounded corners, no shadows.
- Buttons are dark gray fills with a muted bracketed shortcut hint, e.g. `ADD [CTRL+A]`.
- The active or selected item is an inverted light block (light background, dark text).
- Secondary text and 1px borders use muted gray.
- Reuse existing shared components and theme tokens (including the dark/light toggle) if they exist.
- Do not introduce new colors beyond the user-chosen tag and category colors.

## Layout

- Two tabs (headlessui `Tab`): **TAGS** and **CATEGORIES**. Switch with `[1]` / `[2]`.
- Tabs are styled as an inverted block when active, like the top nav.
- Each tab has a toolbar row with a list below it.

## Tags tab

**Toolbar**

- `NEW [N]` button.
- Category filter (`Listbox`): ALL, UNCATEGORIZED, then each category.
- Sort toggle: NAME / LAST USED.

**List rows**

- Square color swatch, name, category label.
- BILLABLE badge with rate (e.g. `12.50/H`).
- Last used (relative time, or `NEVER`).
- EDIT and DELETE actions.

**Behavior**

- Use `listTags({ categoryId, sortBy })` and refetch when the filters change.
- A tag whose category is deleted or missing shows as UNCATEGORIZED.

## Tag form

A headlessui `Dialog` + `Transition`, used for both create and edit.

- **Name:** text input, max 32 characters, live character counter.
- **Category:** optional `Listbox` with a NONE option, sourced from `listCategories()`. If there are no categories, show an inline `CREATE CATEGORY` link that switches to the CATEGORIES tab.
- **Color:** optional. A row of preset swatches, a hex input (`#RRGGBB`) and a CLEAR option. Validate before submit.
- **Billable:** headlessui `Switch`. When on, show a billing rate input.
  - The user types major units (`12.50`). Convert to integer minor units before calling the manager, and convert back when editing.
  - When off, hide the input and do not send a rate.
- **Buttons:** `SAVE [CTRL+ENTER]` and `CANCEL [ESC]`.

## Categories tab

**Toolbar:** `NEW [N]`.

**Rows:** color swatch, name, tag count, EDIT and DELETE.

- Derive the tag count from the already-loaded tags, with no extra queries.

**Category form** (`Dialog`)

- Name: max 32 characters, with a counter.
- Color: same picker as tags, but required.

## Delete

- Confirm with a headlessui `Dialog`. Soft delete via the manager.
- The category confirmation must say how many tags use it and that they will show as UNCATEGORIZED. Tags are not modified.

## State and errors

- **Loading:** text-only indicator in the existing style (`LOADING...`), no spinners.
- **Empty:** `NO TAGS YET. PRESS [N] TO CREATE ONE.` (same pattern for categories).
- **Errors:** catch `TagError` / `CategoryError` from the managers.
  - If `error.field` is set, show the message under that field.
  - Otherwise show a banner at the top of the dialog (or the page, for list-load errors) with a RETRY action.
- **Submitting:** disable submit and show `SAVING...` while a request is in flight. Prevent double submits.
- **After success:** after a successful create, edit or delete, refetch the affected list and close the dialog. No optimistic updates.

## Keyboard and accessibility

- Global shortcuts: `[N]` new, `[1]` / `[2]` switch tabs. Ignore them while typing in an input or while a dialog is open.
- Dialogs trap focus and close on ESC. Return focus to the trigger on close.
- Every interactive element is keyboard reachable, with a visible focus style (inverted block or 1px light outline).
- Swatches need `aria-label`s. The switch needs a label.
- Contrast must stay readable on both themes. Do not rely on color alone.

## Deliverables

- `app/tags/page.tsx`.
- Components: `TagList`, `TagForm`, `CategoryList`, `CategoryForm`, `ColorPicker`, `ConfirmDialog` (reuse existing ones if present).
- A small `useTagsData(uid)` hook that owns loading, error and refetch state.
- Do not modify the manager files. If a manager lacks something the UI needs, list it at the end instead of working around it.
