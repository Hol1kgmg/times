import { describe, expect, it } from "vitest";
import { digest, TIMELINE_PAGE_SIZE } from "#/shared/api";
import { appendNewer, prependOlder, timelineSearch } from "./timeline";

describe("the date in the timeline URL", () => {
  it("opens without a date and marks it unreadable instead of failing to open", () => {
    expect(timelineSearch.parse({ date: "2025-1-10" })).toStrictEqual({
      date: undefined,
      unreadable: true,
    });
  });
});

const day = (n: number) =>
  digest.parse({
    id: `0b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`,
    entryDate: `2026-10-${String(n).padStart(2, "0")}`,
    status: "published",
    articles: [],
  });

const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => day(from - i));

describe(prependOlder, () => {
  it("puts a full page oldest first above the current posts and expects more", () => {
    const page = days(TIMELINE_PAGE_SIZE, TIMELINE_PAGE_SIZE);
    const current = { digests: [day(20)], olderDone: false, newerDone: true };
    expect(prependOlder(current, page)).toStrictEqual({
      digests: [...page.toReversed(), day(20)],
      olderDone: false,
      newerDone: true,
    });
  });

  it("stops going back when a page is shorter than the page size", () => {
    const current = { digests: [day(20)], olderDone: false, newerDone: true };
    expect(prependOlder(current, [day(2), day(1)]).olderDone).toBeTruthy();
  });
});

describe(appendNewer, () => {
  it("puts newer posts oldest first below the current posts and stops at the latest", () => {
    const current = { digests: [day(1)], olderDone: true, newerDone: false };
    expect(appendNewer(current, [day(3), day(2)])).toStrictEqual({
      digests: [day(1), day(2), day(3)],
      olderDone: true,
      newerDone: true,
    });
  });
});
