# Prompt: Refactor content forms into `components/content/content-form/`

## Target

```
components/content/content-form/
  content-form.tsx              // ContentForm (base modal shell — yellow in image)
  content-form-field.tsx        // ContentFormField, ContentFormLabel, ContentFormHint
  content-form-input.tsx        // ContentFormInput (char-limited text input)
  content-form-select.tsx       // ContentFormSelect (dropdown-backed select)
  content-form-date-picker.tsx  // ContentFormDatePicker
  content-form-duration.tsx     // ContentFormDuration
  content-form-color-picker.tsx // ContentFormColorPicker
  content-form-switch.tsx       // ContentFormSwitch, ContentFormSegmented
  content-form-footer.tsx       // ContentFormFooter (CANCEL / SAVE)
refactors:
  - app/tags/ (tag form, category form)
  - app/books/ (book form)
  - app/projects/ (project form)
  - app/goals/ (goal form)
```

Delete the page-local form components and duplicated field/error/footer wiring that these replace. Do not touch managers, `lib/format.ts`, `lib/colors.ts`, or `components/dropdown.tsx` beyond rule 1.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read every existing form and its dependencies: `app/tags/_components/ui.tsx` (`ErrorBanner`, `FieldError`, `Modal`, `dialogButtonClassName`, `dialogFooterClassName`, `fieldClassName`, `inputClassName`, `labelClassName`, `primaryButtonClassName`, `quietButtonClassName`), `ColorPicker`, `ConfirmDialog`, `utils`, tag/category/book/project/goal forms, `DurationInput`, `ProgressBar`, `DeadlineLabel`, and each form's data hooks.
3. Read `components/dropdown.tsx`, `components/icons/down`, the icon set, `components/shortcut`, and `KbdShortcuts`. Learn each API before writing.
4. Read `lib/format.ts` (`formatDeadlineDate`, last-used formatter), `lib/colors.ts`, `lib/id.ts`, `docs/firestore-model.md`.
5. Read manager signatures: `createProjectManager(uid, timezone)`, tag/category/book/goal managers `(uid)`. Note `*Error.field` shape.
6. List what you will move, merge, generalize, and delete before changing anything.

## Rules

1. **Dropdowns use `components/dropdown.tsx`.** Extend it minimally if needed (multi-select, custom trigger, check marker) and report the change.
2. **Headless UI first.** `Button` for buttons, `Input` in `Field`/`Label` (label may be `sr-only`), `Listbox` via `dropdown.tsx` for selects, `Switch` for booleans, `Tab`/`RadioGroup` for segmented. Plain `div`/`ul`/`li` for layout.
3. **Reuse `app/tags/_components/ui.tsx`.** Do not copy implementations. Extend it minimally if needed and report.
4. **Shortcuts via `Shortcut` + `KbdShortcuts`.** Never hardcode `[ESC]`/`[CTRL+ENTER]`; never raw `keydown`. Register `ESC` (close) and `CTRL+ENTER` (submit) while open only. If `ui.Modal` already closes on `ESC`, use it and register only `CTRL+ENTER` — report which path.
5. **Icons from `components/icons/`.** Add `plus` (kebab-case, named export) if missing for the custom color swatch. Use the existing check icon from `dropdown.tsx`/`ContentFilter` for selected options — do not double-render the down icon if `dropdown.tsx` already renders it.
6. **`SubmitEvent`**, not `FormEvent`, in every `onSubmit` (`AGENTS.md`).
7. Design language: monospace, all caps, flat rectangles, no rounded corners or shadows, theme tokens (dark/light), no new colors beyond user-chosen swatches. `cn` from `"cn"`. Files kebab-case, named exports.
8. Do not edit managers, `components/dropdown.tsx` (beyond rule 1), or top nav. Do not edit `ui.tsx` beyond minimal reported additions.

## Components

### `content-form.tsx` — `ContentForm` (yellow base)

```ts
{
  open: boolean; onClose: () => void;
  onSubmit: (e: SubmitEvent) => void | Promise<void>;
  title: string;                   // "EDIT TAG", "EDIT PROJECT", "EDIT GOAL"
  submitLabel?: string;            // "SAVE"
  submitShortcut?: string;         // "CTRL+ENTER"
  cancelLabel?: string;            // "CANCEL"
  cancelShortcut?: string;         // "ESC"
  busy?: boolean;                  // disables SAVE, keeps CANCEL/CLOSE usable
  error?: string | null;           // ErrorBanner above footer
  children: ReactNode;
  headerMeta?: ReactNode;          // e.g. SPENT 15H 23M · LAST USED 14D AGO
}
```

- Uses `Modal` from `ui.tsx` — no new dialog primitive.
- **Header:** title left; a real headlessui `Button` labeled `CLOSE` with the `ESC` hint via `Shortcut` on the right (not a bare `ESC` text). Calls `onClose`.
- **Body:** scrollable, single column, vertical gap. No horizontal scroll at 375px.
- **Footer:** `ContentFormFooter`. `SAVE` is `type="submit"`, inside `<form>`.
- **Keyboard:** `ESC` closes, `CTRL+ENTER` submits, registered via `KbdShortcuts` while open; unregister on close. Report if `Modal` already handles `ESC`.
- Validation stays in each page's form and surfaces via `FieldError` (field) and `error` (form-level, `ErrorBanner`). Do not rewrite validation logic.

### `content-form-field.tsx` — `ContentFormField`, `ContentFormLabel`, `ContentFormHint`

- `ContentFormField`: `{ label; hint?; error?; children; className? }`. Uses `Field` + `Label` (`labelClassName`, `sr-only` when needed) and `FieldError` from `ui.tsx`.
- `ContentFormLabel`: `{ children; htmlFor?; charLimit?: { value; max } }`. Right-aligned `12 / 64` when present. `whitespace-nowrap`.
- `ContentFormHint`: muted helper line (`= 50H`), monospace.
- Use `fieldClassName`/`labelClassName` from `ui.tsx` where they cover; only add exports if a prop truly needs it.

### `content-form-input.tsx` — `ContentFormInput`

`{ value; onChange; maxLength; placeholder?; required?; autoFocus?; disabled?; name?; id?; showCharLimit?: boolean }`.

- `Input` in `Field`, `inputClassName` from `ui.tsx`. Char counter via `ContentFormLabel.charLimit` when `showCharLimit !== false` (default `true`; goals passes `false` if needed).
- Pick one `onChange` convention: `(v: string) => void`. State it in the report.

### `content-form-select.tsx` — `ContentFormSelect`

`{ label; value; onChange; options: { value; label }[]; placeholder?; disabled?; error? }`.

- Built on `dropdown.tsx` (rule 1). Trigger shows label + current value + down icon (only if `dropdown.tsx` doesn't already render it).
- Selected: check mark. Highlighted: 1px outline. No background change.
- Used for `CATEGORY` on the tag form. No keybinds. Focus returns to trigger on close.

### `content-form-date-picker.tsx` — `ContentFormDatePicker`

`{ label; value: string; onChange; error?; disabled? }`.

- `value` is `YYYY-MM-DD` end-to-end. Display uses `formatDeadlineDate` (`DECEMBER 02, 2026`). Never a `Date`/Timestamp.
- Wrap the existing picker; if it's a native `input type="date"` styled as a dropdown, keep it styled as `ContentFormSelect` (trigger + `down`). Do not write a new calendar.

### `content-form-duration.tsx` — `ContentFormDuration`

`{ label; value; onChange; error?; disabled?; hintPrefix?: string }`.

- Wraps `DurationInput` (accepts `2h30m`, `90m`, `1.5h`, `2:30`; preserve grammar). `ContentFormHint` shows live parsed `= 50H`.
- Move `DurationInput` if imported by >1 page: to `components/content/content-form/` if only content forms use it, otherwise `components/`. Report the path chosen.

### `content-form-color-picker.tsx` — `ContentFormColorPicker`

`{ label; value?: string; onChange: (v: string | undefined) => void }`.

- Generalizes `app/tags/_components/ColorPicker`. Normalize with `lib/colors.ts`; emit `#RRGGBB` uppercase; cleared → `undefined` (page maps to `deleteField()`).
- **Replace the gray placeholder swatch with a bordered `+` icon** (add `plus` to `components/icons/` if missing). Keep the hex input and `CLEAR` (sets `undefined`).
- Swatches are headlessui `Button`s; `stopPropagation` on click/keydown.

### `content-form-switch.tsx` — `ContentFormSwitch`, `ContentFormSegmented`

- `ContentFormSwitch`: `{ label; checked; onChange; disabled? }`. `Switch` + `Label` (`BILLABLE`). Full-width row, switch right.
- `ContentFormSegmented`: `{ label?; value; onChange; options: { value; label }[] }`. `Tab`/`RadioGroup`, 4 across at 375px if labels fit, else 2×2. Flat, no radius. Selected segment inverted (this is a segmented control, not a dropdown item).

### `content-form-footer.tsx` — `ContentFormFooter`

`{ cancelLabel?; cancelShortcut?; submitLabel?; submitShortcut?; onCancel; busy? }`.

- `dialogFooterClassName`, `quietButtonClassName`, `primaryButtonClassName` from `ui.tsx`.
- `CANCEL` `type="button"`; `SAVE` `type="submit"` with `Shortcut` hint. Stacks below `sm`, inline above; ≥44px targets.

## Page wiring

| Form              | Composition                                                                                                                                                                               | Notes                                                                                |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Tags: tag         | `ContentForm` (EDIT TAG), `ContentFormInput` (NAME, 32, `6/32`), `ContentFormSelect` (CATEGORY), `ContentFormColorPicker`, `ContentFormSwitch` (BILLABLE), `ContentFormFooter`            | Category list from `listCategories()`.                                               |
| Tags: category    | `ContentForm` (EDIT CATEGORY), `ContentFormInput` (NAME), `ContentFormColorPicker`, `ContentFormFooter`                                                                                   | No switch, no select.                                                                |
| Books: book       | `ContentForm` (EDIT BOOK), `ContentFormInput` (NAME, authors), `ContentFormColorPicker`, `ContentFormFooter`                                                                              | Keep client-side search unchanged.                                                   |
| Projects: project | `ContentForm` (EDIT PROJECT), `ContentFormInput` (NAME, 64), `ContentFormDatePicker` (DEADLINE), `ContentFormDuration` (ESTIMATE, `= 50H`), `ContentFormColorPicker`, `ContentFormFooter` | `headerMeta`: `SPENT 15H 23M · LAST USED 14D AGO`. Timezone-aware manager untouched. |
| Goals: goal       | `ContentForm` (EDIT GOAL), `ContentFormSegmented` (PERIOD), `ContentFormDuration` (TARGET, `= 6H`, `MAX 24H` label hint), `ContentFormInput` (NAME, 32), `ContentFormFooter`              | See goals special cases.                                                             |

### Goals special cases (report how each is handled)

1. **`PERIOD` is segmented** (`PRIMARY | DAILY | WEEKLY | MONTHLY`), not a dropdown, and registers no keybinds. Arrow keys navigate.
2. **`TARGET` label carries `MAX 24H`** on the right (like a char limit, but a cap). Use `ContentFormLabel`'s right slot or a variant; never truncate.
3. **`NAME` shows `0/32`** and is auto-populated from period + target until the user edits it. Preserve the existing derivation exactly.
4. **No color picker, no billable switch.**
5. **`COUNTS ALL TRACKED TIME`** hint if present today — `ContentFormHint`, all caps, muted. Do not add if absent.

## Manager / hook / lib compatibility

- **Timezones:** project form gets timezone from the page (already loaded); no re-fetch inside the form.
- **Colors:** component emits `undefined` on clear; page maps to `deleteField()`. Normalize with `lib/colors.ts`.
- **Deadline:** `YYYY-MM-DD` strings end-to-end; display via `formatDeadlineDate`.
- **Last-used:** use the shared formatter; never re-implement `NEVER` / `10H AGO`.
- **`*Error.field`:** map to `FieldError` on the matching field; form-level errors to `error` (`ErrorBanner`). Discard stale submissions per existing guards.
- **Refetch:** page's `onSubmit` owns refetch; form closes on success only; page decides.
- **`SubmitEvent`** everywhere; **`newId()`** from `lib/id.ts`; no `lib/ids.ts`.

## Cleanup

- Delete page-local form components and duplicated field/input/label/footer markup, color-picker wiring, and hardcoded shortcut strings. No old + new coexistence.
- Move `DurationInput` if imported by more than one page (see above) and update importers.

## Responsive

- Mobile-first (375px), scale at `md:`. Form body scrolls; header/footer pinned. Controls ≥44px, labels never wrap, inputs ≥16px font (iOS zoom). No horizontal scroll from 320px. `min-w-0` + `truncate` on flex children.

## Verification

1. `bun run lint`, `bun run build`, `bun test lib` — fix what you introduce.
2. At 375px and 1280px, open create + edit on all five forms:
   - Base: `CLOSE [ESC]` button top-right, footer `CANCEL [ESC]` / `SAVE [CTRL+ENTER]`, `ErrorBanner` above footer.
   - Tag: `6/32` live, CATEGORY dropdown (check mark, single down icon), COLOR with bordered `+` and `CLEAR`, BILLABLE switch.
   - Project: `headerMeta`, `DEADLINE` shows `DECEMBER 02, 2026` and submits `YYYY-MM-DD`, `ESTIMATE` `= 50H`.
   - Goal: PERIOD 4 segments with PRIMARY selected, TARGET `MAX 24H` + `= 6H`, NAME `0/32`, no color/switch.
3. Keyboard: `ESC` closes every form; `CTRL+ENTER` submits; `ESC` in CATEGORY closes only the dropdown; arrows/Enter/ESC in dropdowns and segmented; focus returns to the invoking trigger (`NEW`, `MANAGE → Edit`) on close.
4. Exactly one `CTRL+ENTER` and one `ESC` registration while a form is open; none while closed. No raw `keydown`.
5. Submit valid, field-scoped manager error, and simulated failure (SAVE re-enabled, dialog stays open). Colors normalized uppercase; cleared color omitted/`deleteField()`.
6. Refetch after write and stale-response guard still work on all five pages; project form uses page-loaded timezone.

## Output

Report: files created/moved/generalized/deleted; exact `components/dropdown.tsx` change; exact `ui.tsx` change; how `Shortcut` vs `KbdShortcuts` split (who handles `ESC`); chosen `onChange` signature; where `DurationInput` moved and why; icon(s) added and check-icon reuse; how goals name auto-derivation was preserved; anything not done as specified.
