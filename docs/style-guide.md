# Chrono Tagger Style Guide

## Design direction

Chrono Tagger uses a terminal-inspired, utilitarian interface:

- Monospace typography for all text.
- Uppercase labels, navigation, buttons, metadata, and status text.
- Dark-first presentation with a high-contrast light alternative.
- Flat surfaces, square corners, and 1px borders instead of rounded cards or elevation.
- Inverted foreground/background pairs to indicate selection, focus, and primary emphasis.
- Compact desktop density, with larger touch targets on mobile.
- No gradients, illustrations, or decorative color. User-selected colors are the main source of color variety.

The interface should feel like a focused time-tracking instrument: sparse, legible, and keyboard-friendly.

## Theme setup

The app uses Tailwind CSS v4. There is no `tailwind.config.*`; theme tokens are declared in `app/globals.css`.

- Theme strategy: class-based via `next-themes` in `components/theme-provider.tsx`.
- Default theme: `dark`.
- Toggle: `ThemeSwitcher` or the `d` hotkey.
- Dark variant: `@custom-variant dark (&:where(.dark, .dark *))`.
- Font: DM Mono loaded with `next/font/google` and exposed as `--font-dm-mono`.
- `--font-sans`, `--font-mono`, and the default font families all point to DM Mono.

### Theme tokens

| Token          | Light     | Dark      | Primary use                               |
| -------------- | --------- | --------- | ----------------------------------------- |
| `--background` | `#ffffff` | `#0a0a0a` | Body, dialogs, dropdowns, footer controls |
| `--foreground` | `#0a0a0a` | `#f1f5f9` | Body text, borders, selected surfaces     |

These map to Tailwind classes:

- `bg-background`, `text-background`
- `bg-foreground`, `text-foreground`
- Opacity variants such as `border-foreground/20`, `text-foreground/60`, `bg-foreground/10`
- Focus outlines such as `outline-foreground`

The root `<html>` is always `bg-slate-950`. This means the app has a dark browser background even in light mode, and the fixed navigation and daily-goal footer remain dark in both themes.

## Typography

DM Mono is used everywhere, with weights 300, 400, and 500 loaded.

| Role          | Typical classes                                      | Examples                       |
| ------------- | ---------------------------------------------------- | ------------------------------ |
| Timer display | `font-mono text-6xl md:text-8xl`                     | Main timer                     |
| Page title    | `text-2xl uppercase`                                 | Terms                          |
| Section title | `text-lg uppercase`                                  | Profile, reset password        |
| Dialog title  | `text-sm uppercase`                                  | Shared `Modal`                 |
| Body          | `text-sm`                                            | Terms paragraphs, descriptions |
| Form input    | `text-base`                                          | Shared inputs, panel search    |
| Metadata      | `text-xs text-foreground/60 uppercase`               | Counts, last used, helper text |
| Form label    | `text-xs tracking-wide text-foreground/60 uppercase` | Shared `labelClassName`        |

Conventions:

- UI copy is lowercase in source and rendered uppercase through CSS.
- Body copy that should remain readable uses `normal-case` or omits `uppercase` (terms page, deadline dates, profile values).
- `leading-none` is used for compact buttons; `leading-relaxed` is used for terms paragraphs.
- Font weight utilities are rarely used. Hierarchy comes from size, opacity, borders, and inversion rather than bold text.

## Layout and shape

- Fixed navigation at the top; content pages use `pt-16` and usually `pb-24`.
- Timer page fills the viewport with `h-screen` and vertically centers its controls.
- Fixed `DailyGoal` footer sits at the bottom of the timer page.
- List pages use `mx-auto max-w-4xl`, `px-3 md:px-6`, and `gap-3`.
- Dialogs use `max-w-lg`; the timer panel uses `max-w-xl`; auth and profile use `max-w-md`.
- Surfaces use `border border-foreground/20` through `/40`.
- Corners are square. Avoid `rounded-*` unless explicitly matching an existing case.
- Shadows are almost absent. The default dropdown uses `shadow-md`; content dropdowns use `shadow-none`.
- Mobile controls generally use `min-h-11` (44px) and collapse to smaller heights at `md`.
- Modal overlays are `bg-black/70`.

## Interaction patterns

- Primary emphasis: `bg-foreground text-background`.
- Primary button: `bg-zinc-800 text-zinc-100 hover:bg-zinc-700`.
- Quiet button: `text-foreground hover:bg-foreground hover:text-background`.
- Subtle hover: `hover:bg-foreground/10`.
- Selected tab or active dropdown item: `bg-foreground text-background`.
- Focus: the shared `focusRing` constant, using `outline-1`, `outline-offset-2`, and `outline-foreground`.
- Disabled: `cursor-not-allowed opacity-50`.
- Keyboard hints use bracketed uppercase text through `KbdShortcut`, styled `text-zinc-500`.
- Destructive confirmation reuses the primary button and adds `hover:bg-red-700`.

Reuse the exported classes from `app/tags/_components/ui.tsx` before creating new button, input, label, field, or dialog styles.

## Color inventory

### Semantic theme colors

| Utility                 | Where used                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------- |
| `bg-background`         | Auth checking screen, shared modal, timer panel, dropdown menu, sticky dialog footer               |
| `text-background`       | Inverted button text, selected tabs, selected rows, checked checkbox glyph, hovered quiet controls |
| `bg-foreground`         | Selected tabs, checked checkboxes, progress fill, dropdown active state, quiet-button hover        |
| `text-foreground`       | Default text, dropdown items, panel text, tabs, active/hover text                                  |
| `border-foreground`     | Selected/checked borders                                                                           |
| `border-foreground/20`  | Default borders for inputs, list frames, headers, tabs, cards, dropdown separators, list dividers  |
| `border-foreground/30`  | Dialog and panel outlines, progress track                                                          |
| `border-foreground/40`  | Color swatches, switch off-state                                                                   |
| `border-foreground/50`  | Checkbox border, hovered content filter/manage controls                                            |
| `border-foreground/60`  | Focused input border                                                                               |
| `divide-foreground/20`  | Rows in tags, books, projects, panel lists, profile details                                        |
| `bg-foreground/10`      | Row hover, tab hover, unselected filter hover, invalid color-swatch placeholder                    |
| `bg-foreground/20`      | Dropdown separator                                                                                 |
| `text-foreground/40`    | Input placeholders                                                                                 |
| `text-foreground/50`    | Deadline date, duration helper text                                                                |
| `text-foreground/60`    | Muted labels, counts, helper text, list metadata, empty/loading text, dialog descriptions          |
| `text-foreground/80`    | Terms body copy, count when filtered                                                               |
| `outline-foreground`    | Focus ring, selected color swatch, progress focus, date input wrapper                              |
| `outline-foreground/40` | Hovered panel row                                                                                  |
| `bg-black/70`           | Modal and panel backdrop                                                                           |

### Hardcoded palette colors

| Utility             | Approximate value        | Where used                                                                                                                      |
| ------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `bg-slate-950`      | `#020617`                | Root `<html>`, fixed navigation bar, daily-goal footer                                                                          |
| `bg-slate-100`      | `#f1f5f9`                | Navigation link hover/active, daily-goal progress fill                                                                          |
| `text-slate-950`    | `#020617`                | Navigation link hover/active                                                                                                    |
| `text-slate-100`    | `#f1f5f9`                | Daily-goal footer text                                                                                                          |
| `bg-zinc-500`       | `#71717a`                | Divider between theme switcher and user menu                                                                                    |
| `text-zinc-500`     | `#71717a`                | Auth labels and skeleton text, forgot-password labels and copy, profile labels and loading text, terms metadata, shortcut hints |
| `bg-zinc-800`       | `#27272a`                | Primary buttons (`primaryButtonClassName`), login/register/forgot submit buttons, timer controls                                |
| `bg-zinc-800/50`    | `rgb(39 39 42 / 0.5)`    | Auth loading skeleton button placeholder                                                                                        |
| `text-zinc-100`     | `#f4f4f5`                | Primary button text                                                                                                             |
| `bg-zinc-700`       | `#3f3f46`                | Primary button hover, timer control hover                                                                                       |
| `text-red-500`      | `#ef4444`                | Login, register, and profile error messages; password mismatch message                                                          |
| `text-red-600`      | `#dc2626`                | `FieldError` in light mode, `ErrorBanner` text/border in light mode                                                             |
| `text-red-400`      | `#f87171`                | `FieldError` and `ErrorBanner` in dark mode                                                                                     |
| `border-red-600/60` | `rgb(220 38 38 / 0.6)`   | `ErrorBanner` border in light mode                                                                                              |
| `border-red-400/60` | `rgb(248 113 113 / 0.6)` | `ErrorBanner` border and retry button in dark mode                                                                              |
| `bg-red-600`        | `#dc2626`                | `ErrorBanner` retry hover in light mode                                                                                         |
| `bg-red-400`        | `#f87171`                | `ErrorBanner` retry hover in dark mode                                                                                          |
| `bg-red-700`        | `#b91c1c`                | Destructive confirmation hover                                                                                                  |
| `text-blue-500`     | `#3b82f6`                | Forgot-password link and terms link                                                                                             |

### Dynamic colors

The user menu passes literal color names into `Dropdown`, which uses them through the `--item-color` CSS variable:

- `yellow` for “get premium”.
- `red` for “sign out”.

Hovered, focused, and active dropdown items use the item color as the background and `--background` as the text color.

### User content colors

`COLOR_PRESETS` in `app/tags/_components/utils.ts` provides the colors for tags, categories, books, and projects:

| Preset | Hex       |
| ------ | --------- |
| Red    | `#EF4444` |
| Orange | `#F97316` |
| Yellow | `#EAB308` |
| Green  | `#22C55E` |
| Teal   | `#14B8A6` |
| Blue   | `#3B82F6` |
| Violet | `#8B5CF6` |
| Pink   | `#EC4899` |
| Slate  | `#94A3B8` |

These colors are stored as uppercase `#RRGGBB` values and rendered through inline styles on swatches and list markers. They are data, not theme tokens. Selected swatches get `outline-foreground`; unselected swatches get `border-foreground/40`.

## Current inconsistencies

These are known differences to resolve when hardcoded colors move into theme tokens:

- `bg-slate-950` on the root, navbar, and daily goal is hardcoded dark chrome, so light mode still has dark navigation and footer surfaces.
- Navigation uses fixed `slate-100`/`slate-950` inversion instead of `foreground`/`background`.
- Muted text is split between `text-zinc-500` (auth, forgot, profile, terms, shortcuts) and `text-foreground/60` (content and forms). The zinc variant does not adapt to theme.
- Error text is split between `text-red-500` (auth/profile), `text-red-600 dark:text-red-400` (forms/banners), and `hover:bg-red-700` (destructive action).
- Links use fixed `text-blue-500` rather than a semantic link color.
- `bg-zinc-800/50` is a one-off skeleton color.
- The daily-goal track uses fixed `bg-zinc-800` with a `bg-slate-100` fill.

## Future token direction

When replacing hardcoded colors, prefer semantic names over palette names:

- `chrome` / `chrome-foreground`: fixed navigation and footer surfaces.
- `chrome-hover` / `chrome-active`: navigation interaction states.
- `muted`: shared secondary text, replacing both `zinc-500` and most `foreground/60` usage.
- `primary` / `primary-foreground` / `primary-hover`: zinc button family.
- `danger` / `danger-foreground` / `danger-hover`: errors and destructive actions.
- `link`: dedicated link color.
- `skeleton`: loading placeholders.
- `overlay`: modal/panel backdrop.
- `track` / `track-fill`: progress indicators.

Keep user-selected colors separate from these tokens. They are content data and should continue to be validated, normalized, and stored independently of the theme.
