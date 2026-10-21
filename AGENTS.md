<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:browser-agent-rules -->

- `agent-browser` is globally installed, no need to look for it every time
- when using agent browser to test the UI, use `AGENT_BROWSER_ACCOUNT_EMAIL` and `AGENT_BROWSER_ACCOUNT_PASSWORD` from `.env.local` to sign in instead of creating a new account every time

<!-- END:browser-agent-rules -->

# Chrono Tagger

## Commands

- Bun project (`bun@1.4.2`): use `bun install` and `bun run dev`.
- `bun run lint` runs `prettier . --write` then ESLint, so it rewrites files. Run it before handoff, then run `bunx tsc --noEmit`.
- Production verification is `bunx next build`. There are no tests or test runner yet.
- Firebase web config comes from `NEXT_PUBLIC_FIREBASE_*` in `.env.local` (gitignored).

## Architecture

- Next.js App Router client app using the Firebase Web SDK. Feature data lives under `users/{uid}/...`.
- All feature data access goes through `lib/managers/*`. Managers validate input, map Firebase errors to typed `*Error` classes with an optional `field`, and return `Date` objects for timestamp fields. Reuse `projectProgress`, `isOverdue`, and `wasCompletedLate` instead of duplicating rules.
- Deletes are soft: managers set `deletedAt`, and list queries exclude deleted docs. Do not hard-delete.
- `docs/firestore-model.md` documents the schema. Rules enforce exact field sets (`keys().hasOnly(...)`), so model changes require `firestore.rules` updates; composite list queries require `firestore.indexes.json` updates. Deploy with `firebase deploy --only firestore:rules,firestore:indexes` (default project: `chrono-tagger`).
- Project dates are timezone-dependent. Load the IANA timezone from `users/{uid}.timezone` (see `app/projects/page.tsx`); `createProjectManager(uid, timezone)` requires it. Book, tag, and category managers take only `uid`.
- Generic UI shared by tags, books, and projects lives in `app/tags/_components/` (`ui.tsx`, `ConfirmDialog`, `ColorPicker`, `utils`), despite the path. Reuse it.
- Create IDs with `newId()` from `lib/id.ts`; `docs/prompts/*.md` sometimes references the old `lib/ids.ts` path.

## Conventions

- Project `deadline` is stored and compared as `YYYY-MM-DD`, never as a Firestore Timestamp/`Date`. Display it with `formatDeadlineDate` from `lib/format.ts`.
- Colors: normalize with `lib/colors.ts`; store uppercase `#RRGGBB`, omit unset values, and use `deleteField()` to clear.
- List rows (tags, categories, books, projects) open edit on row click or `Enter`. Nested action buttons must stop click and keydown propagation or they also trigger the row.
- Use `cn` from the `"cn"` package and Tailwind theme tokens (`foreground`, `background`, etc.); Prettier's Tailwind plugin sorts classes.
