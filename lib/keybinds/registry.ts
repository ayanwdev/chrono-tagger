export type KeybindScope = "global" | "page" | "dialog";

export type KeybindDef = {
  /** Key combo, e.g. `ctrl+enter`, `escape`, `/`, `n`. */
  keys: string;
  scope: KeybindScope;
  description: string;
  /** Allow the binding while focus is in an input, textarea, select or contenteditable. */
  allowInInput?: boolean;
  /** Fire on key repeat. Off by default. */
  repeat?: boolean;
  /** The hint is rendered from the registry, but a library (or a field) handles the key. */
  displayOnly?: boolean;
  /** Global binding that must not fire while a dialog is open. */
  suspendInDialog?: boolean;
  /**
   * Groups page bindings that share keys on different screens. Two page
   * bindings only conflict when their keys and contexts both match.
   */
  context?: string;
};

/**
 * Single source of truth for every shortcut the app handles or hints.
 *
 * Ids are permanent (`area.action`) so bindings can be remapped later. The
 * keys are parsed by `lib/keybinds/parse.ts`; hints come from the same entry,
 * so a hint can never disagree with a working key.
 *
 * `docs/keybinds.md` documents the same set and must stay in sync.
 */
export const KEYBINDS = {
  "global.theme-toggle": {
    keys: "d",
    scope: "global",
    description: "Toggle dark/light theme",
  },

  "timer.add": {
    keys: "ctrl+a",
    scope: "page",
    description: "Open the selection panel",
    context: "timer",
  },
  "timer.toggle": {
    keys: "ctrl+space",
    scope: "page",
    description: "Start, pause or resume the timer",
    context: "timer",
  },
  "timer.reset": {
    keys: "ctrl+r",
    scope: "page",
    description: "Reset and save the session",
    context: "timer",
  },

  "panel.tab-tags": {
    keys: "1",
    scope: "dialog",
    description: "Show the tags tab",
  },
  "panel.tab-books": {
    keys: "2",
    scope: "dialog",
    description: "Show the books tab",
  },
  "panel.tab-projects": {
    keys: "3",
    scope: "dialog",
    description: "Show the projects tab",
  },
  "panel.search": {
    keys: "/",
    scope: "dialog",
    description: "Focus the panel search",
  },

  "content.search": {
    keys: "/",
    scope: "page",
    description: "Focus the page search",
    context: "content",
  },
  "content.new": {
    keys: "n",
    scope: "page",
    description: "Open the new form",
    context: "content",
  },

  "stats.tab-dashboard": {
    keys: "1",
    scope: "page",
    description: "Show the dashboard tab",
    context: "stats",
  },
  "stats.tab-log": {
    keys: "2",
    scope: "page",
    description: "Show the log tab",
    context: "stats",
  },

  "tags.tab-tags": {
    keys: "1",
    scope: "page",
    description: "Show the tags tab",
    context: "tags",
  },
  "tags.tab-categories": {
    keys: "2",
    scope: "page",
    description: "Show the categories tab",
    context: "tags",
  },

  "projects.filter-active": {
    keys: "1",
    scope: "page",
    description: "Filter projects to active",
    context: "projects",
  },
  "projects.filter-overdue": {
    keys: "2",
    scope: "page",
    description: "Filter projects to overdue",
    context: "projects",
  },
  "projects.filter-completed": {
    keys: "3",
    scope: "page",
    description: "Filter projects to completed",
    context: "projects",
  },
  "projects.filter-all": {
    keys: "4",
    scope: "page",
    description: "Show all projects",
    context: "projects",
  },

  "dialog.save": {
    keys: "ctrl+enter",
    scope: "dialog",
    description: "Save the form",
    allowInInput: true,
  },
  "dialog.save-meta": {
    keys: "meta+enter",
    scope: "dialog",
    description: "Save the form",
    allowInInput: true,
  },
  "dialog.close": {
    keys: "escape",
    scope: "dialog",
    description: "Close the dialog",
    displayOnly: true,
  },

  "authors.add": {
    keys: "enter",
    scope: "dialog",
    description: "Add an author row",
    displayOnly: true,
  },
  "authors.remove": {
    keys: "backspace",
    scope: "dialog",
    description: "Remove an empty author row",
    displayOnly: true,
  },
} as const satisfies Record<string, KeybindDef>;

export type KeybindId = keyof typeof KEYBINDS;
