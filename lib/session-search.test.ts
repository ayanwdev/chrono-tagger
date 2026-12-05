import { describe, expect, test } from "bun:test";
import { sessionMatchesQuery } from "@/lib/session-search";

const timezone = "Asia/Dhaka";
const lookups = {
  tags: new Map([
    ["TAG_1", { name: "Deep Work" }],
    ["TAG_2", { name: "Café" }],
  ]),
  books: new Map([["BOOK_1", { name: "Dune" }]]),
  projects: new Map([["PROJECT_1", { name: "Chrono Tagger" }]]),
};

const session = {
  startedAt: new Date("2026-10-20T04:45:00Z"), // 10:45 in Dhaka
  tagIds: ["TAG_1"],
  bookIds: ["BOOK_1"],
  projectIds: ["PROJECT_1"],
  note: "Refactoring the stats page",
};

function matches(query: string): boolean {
  return sessionMatchesQuery(session, query, timezone, lookups);
}

describe("sessionMatchesQuery", () => {
  test("matches an empty query", () => {
    expect(matches("")).toBe(true);
    expect(matches("   ")).toBe(true);
  });

  test("matches note, case-insensitively", () => {
    expect(matches("stats PAGE")).toBe(true);
    expect(matches("nothing here")).toBe(false);
  });

  test("matches tag, book and project names", () => {
    expect(matches("deep work")).toBe(true);
    expect(matches("dune")).toBe(true);
    expect(matches("chrono tagger")).toBe(true);
  });

  test("matches unicode case-insensitively", () => {
    const cafe = { ...session, tagIds: ["TAG_2"] };

    expect(sessionMatchesQuery(cafe, "CAFÉ", timezone, lookups)).toBe(true);
    expect(sessionMatchesQuery(cafe, "café", timezone, lookups)).toBe(true);
  });

  test("matches the local date label", () => {
    expect(matches("oct 20")).toBe(true);
    expect(matches("2026-10-20")).toBe(true);
    expect(matches("2026-10-21")).toBe(false);
  });

  test("labels unknown ids as deleted", () => {
    const orphan = { ...session, tagIds: ["TAG_MISSING"] };

    expect(sessionMatchesQuery(orphan, "deleted", timezone, lookups)).toBe(
      true,
    );
  });
});
