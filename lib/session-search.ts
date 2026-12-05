import { formatInTimeZone } from "date-fns-tz";

export type SessionSearchLookups = {
  tags: ReadonlyMap<string, { name: string }>;
  books: ReadonlyMap<string, { name: string }>;
  projects: ReadonlyMap<string, { name: string }>;
};

export type SearchableSession = {
  startedAt: Date;
  tagIds: string[];
  bookIds: string[];
  projectIds: string[];
  note?: string;
};

function normalize(value: string): string {
  return value.normalize("NFC").toLocaleLowerCase();
}

function namesFor(
  ids: string[],
  lookup: ReadonlyMap<string, { name: string }>,
): string {
  return ids.map((id) => lookup.get(id)?.name ?? "DELETED").join(" ");
}

function dateLabels(date: Date, timezone: string): string {
  const dayKey = formatInTimeZone(date, timezone, "yyyy-MM-dd");
  const monthDay = formatInTimeZone(date, timezone, "MMM d").toUpperCase();
  const full = formatInTimeZone(date, timezone, "MMM d, yyyy").toUpperCase();

  return `${dayKey} ${monthDay} ${full}`;
}

/**
 * Case-insensitive, unicode-aware match over the note, the local date label
 * (`OCT 20`, `2026-10-20`) and the names of attached tags, books and projects.
 */
export function sessionMatchesQuery(
  session: SearchableSession,
  query: string,
  timezone: string,
  lookups: SessionSearchLookups,
): boolean {
  const term = normalize(query.trim());

  if (!term) {
    return true;
  }

  const haystack = normalize(
    [
      session.note ?? "",
      dateLabels(session.startedAt, timezone),
      namesFor(session.tagIds, lookups.tags),
      namesFor(session.bookIds, lookups.books),
      namesFor(session.projectIds, lookups.projects),
    ].join(" "),
  );

  return haystack.includes(term);
}
