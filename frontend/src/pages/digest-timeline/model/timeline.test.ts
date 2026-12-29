import { describe, expect, it } from "vitest";
import { digest, TIMELINE_PAGE_SIZE } from "#/shared/api";
import {
  appendNewer,
  findByTitle,
  openAfterSearch,
  placementAfterSearch,
  prependOlder,
  timelineSearch,
} from "./timeline";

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

const flags = { hot: false, repost: false, hidden: false, originalStatus: "published" } as const;
const child = (n: number, title: string) => ({
  ...flags,
  id: `1b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`,
  category: "開発技術",
  title,
  url: `https://example.com/${n}`,
});
const parent = (n: number, title: string, children: ReturnType<typeof child>[] = []) => ({
  ...child(n, title),
  listed: true,
  children,
});
const posted = (n: number, articles: unknown[]) => digest.parse({ ...day(n), articles });

describe(findByTitle, () => {
  it("matches part of a title regardless of letter case", () => {
    const digests = [posted(1, [parent(1, "TypeScript 7 released"), parent(2, "Rust news")])];

    expect(findByTitle(digests, "typescript").map((h) => h.url)).toStrictEqual([
      "https://example.com/1",
    ]);
  });

  it("matches child articles but not concealed parents", () => {
    const concealed = { ...parent(1, ""), concealed: true, children: [child(2, "React tips")] };
    const digests = [posted(1, [concealed, parent(3, "React docs", [child(4, "React hooks")])])];

    expect(findByTitle(digests, "react").map((h) => h.url)).toStrictEqual([
      "https://example.com/2",
      "https://example.com/3",
      "https://example.com/4",
    ]);
  });

  it("lists a parent split across categories once", () => {
    const digests = [
      posted(1, [parent(1, "React", [child(2, "a")]), parent(1, "React", [child(3, "b")])]),
    ];

    expect(findByTitle(digests, "react")).toHaveLength(1);
  });

  it("finds nothing for a blank query", () => {
    expect(findByTitle([posted(1, [parent(1, "a b")])], "  ")).toStrictEqual([]);
  });

  it("lists newer dates first", () => {
    const digests = [posted(1, [parent(1, "Go")]), posted(2, [parent(2, "Go")])];

    expect(findByTitle(digests, "go").map((h) => h.entryDate)).toStrictEqual([
      "2026-10-02",
      "2026-10-01",
    ]);
  });

  it("finds articles of digests loaded at either edge, and not of digests not loaded", () => {
    const start = { digests: [posted(5, [parent(5, "Deno")])], olderDone: false, newerDone: false };
    const loaded = appendNewer(prependOlder(start, [posted(4, [parent(4, "Deno")])]), [
      posted(6, [parent(6, "Deno")]),
    ]);

    expect(findByTitle(loaded.digests, "deno").map((h) => h.entryDate)).toStrictEqual([
      "2026-10-06",
      "2026-10-05",
      "2026-10-04",
    ]);
  });
});

describe("where an article opened on the timeline was reached from", () => {
  const pick = { entryDate: "2026-11-09", url: "https://example.com/a" };

  it("counts only the article picked in the search as reached from the search", () => {
    expect([
      placementAfterSearch(pick, "2026-11-09", "https://example.com/a"),
      placementAfterSearch(pick, "2026-11-10", "https://example.com/a"),
      placementAfterSearch(undefined, "2026-11-09", "https://example.com/a"),
    ]).toStrictEqual(["timeline_search", "timeline", "timeline"]);
  });

  it("counts the picked article as reached from the search only the first time, even after other articles", () => {
    const other = openAfterSearch(pick, "2026-11-10", "https://example.com/b");
    const first = openAfterSearch(other.unopened, "2026-11-09", "https://example.com/a");
    const again = openAfterSearch(first.unopened, "2026-11-09", "https://example.com/a");

    expect([other.placement, first.placement, again.placement]).toStrictEqual([
      "timeline",
      "timeline_search",
      "timeline",
    ]);
  });
});
