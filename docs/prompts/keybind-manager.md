---
target:
  - lib/keybinds/ (new, pure: parse, match, format, registry, conflicts)
  - components/keybinds/ (new: provider, scope, hooks)
  - components/shortcut (update: accepts a binding id)
  - KbdShortcuts and CtrlButton (migrate, then delete or slim down)
  - app/layout.tsx (mount the provider)
  - every dialog (scope) and every call site of shortcuts (migrate)
  - docs/keybinds.md (read as the source, update for ids only)
---

# Global keybind manager

Replace the scattered shortcut code with one manager: a single `keydown` listener, a typed registry of every binding, scope handling for pages and dialogs, and hints rendered from the same registry entries that handle the keys. A hint can then never disagree with a working key.

**`docs/keybinds.md` is the source of truth** for which bindings exist. Do not invent bindings, and do not drop any listed there.

## Before coding

1. Read `AGENTS.md` / `CLAUDE.md` if present.
2. Read `docs/keybinds.md` fully. Its format is unknown, so adapt to it. Note each binding's keys, where it applies (global, a page, a dialog, a tab), its description, and anything about inputs or conditions.
3. Read `KbdShortcuts`, `components/shortcut`, `CtrlButton`, `app/layout.tsx`, the shared `Modal` and `ConfirmDialog`, `components/panel.tsx`, and the content components (`ContentNewButton`, `ContentSearch`, `ContentFilter`, `ContentFormBase`).
4. Find **every** place keys are handled or shown: `rg "KbdShortcuts|<Shortcut|CtrlButton|addEventListener\(\"key|onKeyDown|useHotkeys"`. List them all with a short note per file.
5. Compare the doc against the code. Report bindings in the code that the doc lacks, bindings in the doc that the code lacks, and any two bindings on the same key in the same scope.
6. List what you will change before changing it.

## Design

**One provider, one listener.** `KeybindProvider` (a client component) attaches a single `keydown` listener on `document` (bubble phase). Registration state lives in refs, so registering and unregistering never re-renders anything.

**Registry (`lib/keybinds/registry.ts`):** a declarative, typed map built from the doc.

```ts
export const KEYBINDS = {
  "timer.toggle": {
    keys: "ctrl+space",
    scope: "page",
    description: "Start or pause the timer",
  },
  "dialog.save": {
    keys: "ctrl+enter",
    scope: "dialog",
    description: "Save",
    allowInInput: true,
  },
  "dialog.close": {
    keys: "escape",
    scope: "dialog",
    description: "Close",
    displayOnly: true,
  },
  // ...every binding from docs/keybinds.md, with stable ids as "area.action"
} as const satisfies Record<string, KeybindDef>;
export type KeybindId = keyof typeof KEYBINDS;
```

`KeybindDef` fields: `keys`, `scope` (`"global" | "page" | "dialog"`), `description`, and optional `allowInInput`, `repeat`, `displayOnly`, `suspendInDialog` (for global entries). Ids are permanent so remapping can be added later. Remapping itself is **not** part of this task. Do not implement key sequences or a help dialog unless the doc lists them.

**Hooks and components (`components/keybinds/`):**

- `useKeybind(id, handler, opts?: { enabled?: boolean })`: registers the handler for that id in the nearest scope. The keys come **only** from the registry, so a component cannot invent its own. Keep the latest handler in a ref. Unregister on unmount, and honor `enabled`.
- `useKeybindHint(id): string`: the formatted keys, for display only (`CTRL+SPC`, `CTRL+ENTER`, `ESC`, `N`, `/`, `1`). Match the formatting the app already shows today.
- `KeybindScope` (`name="dialog"`): pushes a scope instance onto a stack on mount and pops it on unmount. Bindings registered inside belong to that instance, and the root is the `page` scope.
- `KeybindProvider`: owns the registry, the scope stack and the listener.

**Scope resolution at event time:** the active scope is the topmost mounted dialog `KeybindScope` if one exists, otherwise `page`. A binding fires when its scope is the active one, or when it is `global` (unless it has `suspendInDialog` and a dialog is open). With nested dialogs only the topmost one's bindings fire. Bindings registered inside a `TabPanel` appear and disappear with the panel. Actions that must survive UI swaps (for example the timer's add shortcut when the ADD button is replaced) are registered at page level.

**Firing rules** (all implemented in one pure `shouldFire(event, binding, context)`):

- Ignore `event.isComposing` and keyCode 229 (Bengali and other IME input).
- Ignore `event.repeat` unless the binding sets `repeat`.
- Skip events with `defaultPrevented`.
- **Input policy:** when focus is in an `input`, `textarea`, `select` or contenteditable element, ignore bare keys (no ctrl, meta or alt), and ignore bindings without `allowInInput`. A binding such as `ctrl+enter` is allowed there. `ctrl+a`, `ctrl+c`, `ctrl+v`, `ctrl+x` and `ctrl+z` must never be hijacked inside inputs.
- **Exact modifiers:** match ctrl, alt, meta and shift exactly, with no extras. Printable keys match on `event.key` (lowercased), so `/` and `1` follow the keyboard layout. A shifted symbol listed as `?` or `shift+/` must work either way you parse it.
- Call `preventDefault` for any binding that fires, so `ctrl+s`, `ctrl+a` and `ctrl+p` do not trigger the browser.
- `displayOnly` bindings (such as `ESC`, which headlessui already handles) never register a handler. They exist so the hint renders from one place.
- **Browser-reserved combos** (`ctrl+w`, `ctrl+t`, `ctrl+n`, `ctrl+shift+n`, `ctrl+tab`, `ctrl+r`, `f5`) cannot be overridden by pages. If the doc lists any, report them and do not register them.

**Conflicts:**

- A static check over the registry (run in a unit test and in development at module load): two bindings with the same normalized keys in the same scope are an error, and a `global` binding on the same keys as any other binding is an error. Report any found in the doc.
- At runtime in development only, registering a second handler for the same id in the same scope logs a warning naming it. The latest registration wins.

## Phase A: build the manager and fix the stats page

1. Create `lib/keybinds/`: `parse.ts` (`parseKeys("ctrl+shift+s")` into a normalized form), `match.ts` (`matchesEvent`, `shouldFire`), `format.ts` (`formatKeys`), `registry.ts`, and `conflicts.ts`. All pure, with no React and no DOM beyond event types.
2. Create `components/keybinds/` with the provider, scope and hooks above. Mount `KeybindProvider` in `app/layout.tsx`, inside the auth provider and above everything else.
3. Update `components/shortcut` so `<Shortcut id="..." />` renders the hint from the registry. Keep its existing props working during the migration, and keep the existing touch-device hiding. The ESC hint shows on both CLOSE and CANCEL without registering twice.
4. Keep `KbdShortcuts` and `CtrlButton` working as thin adapters over the manager, so nothing breaks while you migrate.
5. Wrap the contents of the shared `Modal`, `ConfirmDialog` and the panel's dialog in `<KeybindScope name="dialog">` (inside the dialog panel, so it only mounts while the dialog is open).
6. Fix the stats page: make the tab group controlled, register the `1` and `2` tab bindings at page level (outside the panels), and show the hints with `Shortcut`. Report the root cause.
7. Run typecheck, lint and the unit tests before continuing.

## Phase B: migrate every call site

Use the list from step 4 and migrate all of them:

- **Pages and components:** register with `useKeybind(id, handler, { enabled })` and display with `<Shortcut id="..." />`. No string key literals outside `lib/keybinds/registry.ts`.
- **`CtrlButton`:** it must no longer register keys itself. That is why a shortcut used to disappear when its button unmounted. It takes a `keybind` id for the hint and an `action` for clicks. The owning page registers the same action once with `useKeybind`. A disabled button also disables its binding through `enabled`.
- **Content components:** `ContentNewButton` (`N`), `ContentSearch` (`/`), `ContentFilter` option shortcuts, and `ContentFormBase` (`ctrl+enter`, and the `ESC` hint) read their ids from the registry.
- **Panel:** its `1`/`2`/`3` and `/` live in the dialog scope and work while the panel is open. Page bindings are suspended while it is open.
- **Anything with a raw `keydown` listener:** remove it, unless it is an unrelated component-internal interaction such as arrow-key navigation inside a calendar or listbox. List those in the report.

## Phase C: clean up

1. Delete `KbdShortcuts` and the old `CtrlButton` registration code once nothing uses them. Remove unused props from `Shortcut`.
2. Update `docs/keybinds.md` only to add the stable ids (and the scope, if it was missing) and to fix drift you found. Keep the document's existing style. Add a note at the top that `lib/keybinds/registry.ts` is the code source and the two must stay in sync.
3. Add a guard so the rule sticks: a unit test that fails if `docs/keybinds.md` lists an id that the registry lacks or the reverse (only if the doc can be parsed reliably, otherwise skip it and say so), and a test or lint rule that fails when `addEventListener("keydown"` or `onKeyDown` shortcut handling appears outside `lib/keybinds` and `components/keybinds` (with a small allowlist for the internal-navigation cases above).

## Tests

If the project has a test runner:

- `parseKeys` and `formatKeys`, including `ctrl+space` showing as `CTRL+SPC`, `ctrl+enter`, `escape`, `/`, `?`, digits and arrows.
- `matchesEvent`: exact modifiers, no extra modifiers, shifted symbols, layout-independent printable keys.
- `shouldFire`: bare key ignored in an input, `ctrl+enter` allowed in an input, `ctrl+a` never hijacked in an input, IME composition ignored, repeat ignored, `defaultPrevented` ignored, `displayOnly` never fires.
- Scope resolution: no dialog gives `page` plus `global`, one dialog suspends `page`, nested dialogs fire only the topmost, unmounting restores the previous scope.
- Registry conflict detection, using the real registry (it must pass) and a synthetic conflicting one (it must fail).
- Component tests (React Testing Library, if it is set up): the provider fires a handler, a dialog suspends a page binding, and a tab-panel binding disappears with the panel.

## Verification

1. Run typecheck, lint, tests and build, and confirm there are no conflict warnings in the development console.
2. Walk through these in the browser: timer toggle and reset, the add shortcut with and without a selection (and the box or summary swapping in), the panel's `1`/`2`/`3` and `/`, `ctrl+enter` saving a form from inside an input, `ESC` closing dialogs, `N` not firing while a dialog is open, `/` focusing search only on the LOG tab, `1`/`2` on `/tags` and `/stats`, the status keys on `/projects` if the doc lists them, and the theme toggle.
3. Type Bengali text into a search box and confirm no shortcut fires. Hold a key and confirm it does not repeat. Use `ctrl+a` inside an input and confirm it selects text.
4. Confirm every hint shows the key that actually works, and that hints are hidden on touch devices.

## Output

Report the final registry (id, keys, scope), conflicts and mismatches found between the doc and the code, any doc entries you could not implement and why, the call sites migrated, the stats keybind root cause, and anything you could not do as specified.
