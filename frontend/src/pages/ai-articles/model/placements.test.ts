import { describe, expect, it } from "vitest";
import { articleId, digest } from "#/shared/api";
import type { FindRegisteredInput, Placement } from "./placements";
import { findPlacements, findRegisteredInput, rangeInput, toPlacements } from "./placements";

const id = (n: number) => `1b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`;
const child = (n: number, extra: object = {}) => ({
  id: id(n),
  category: "開発技術",
  hot: false,
  repost: false,
  hidden: false,
  originalStatus: "published",
  title: `記事 ${n}`,
  url: `https://example.com/${n}`,
  ...extra,
});
const parent = (n: number, extra: object = {}, children: object[] = []) => ({
  listed: true,
  children,
  ...child(n, extra),
});
const posted = (day: number, status: string, articles: object[]) =>
  digest.parse({
    id: `0b2a2f3e-0000-4000-8000-${String(day).padStart(12, "0")}`,
    entryDate: `2026-10-${String(day).padStart(2, "0")}`,
    status,
    articles,
  });

describe(toPlacements, () => {
  it("turns every placement of every status into a marked row, leaving out parents only called for children", () => {
    const digests = [
      posted(3, "draft", [
        parent(
          1,
          {
            hot: true,
            description: "あ".repeat(120),
            firstPublishedOn: "2026-09-01",
          },
          [child(2, { hidden: true })],
        ),
      ]),
      posted(2, "private", [
        parent(3, { repost: true, listed: false }, [child(4, { repost: true })]),
      ]),
      posted(1, "published", [parent(5, { hidden: true })]),
    ];

    expect(toPlacements(digests)).toStrictEqual([
      {
        id: id(1),
        title: "記事 1",
        url: "https://example.com/1",
        category: "開発技術",
        description: `${"あ".repeat(99)}…`,
        entryDate: "2026-10-03",
        status: "draft",
        hot: true,
        hidden: false,
        repost: false,
      },
      expect.objectContaining({
        id: id(2),
        status: "draft",
        hidden: true,
        parentId: id(1),
      }),
      expect.objectContaining({
        id: id(4),
        entryDate: "2026-10-02",
        repost: true,
        status: "private",
        parentId: id(3),
      }),
      expect.objectContaining({ id: id(5), status: "published", hidden: true }),
    ]);
  });
});

describe("the date range input", () => {
  it.each([
    ["2027-12-31", "2029-01-01", true],
    ["2027-12-31", "2029-01-02", false],
    ["2026-01-10", "2026-01-10", false],
    ["2026-01-11", "2026-01-10", false],
    ["2026-01-10", undefined, false],
  ])(
    "accepts after=%s before=%s only when ordered and at most 366 days apart: %s",
    (after, before, ok) => {
      expect(rangeInput.safeParse({ after, before }).success).toBe(ok);
    },
  );
});

const row = (n: number, extra: Partial<Placement> = {}): Placement => ({
  id: articleId.parse(id(n)),
  title: `記事 ${n}`,
  url: `https://example.com/${n}`,
  category: "開発技術",
  entryDate: "2026-10-01",
  status: "published",
  hot: false,
  hidden: false,
  repost: false,
  ...extra,
});

describe(findPlacements, () => {
  const rows = [
    row(1, { title: "React hooks" }),
    row(2, { url: "https://blog.example.com/react", category: "AI" }),
    row(3, { title: "Hooks と REACT", status: "draft", hot: true }),
    row(4, { url: "https://notexample.com/x", hidden: true }),
  ];
  const range = { after: "2026-09-30", before: "2026-10-02" };

  it.each<[string, Partial<FindRegisteredInput>, number[]]>([
    ["no conditions returns all", {}, [1, 2, 3, 4]],
    [
      "keywords match title or URL ignoring case, more matches first",
      { keywords: [" REACT ", "hooks"] },
      [1, 3, 2],
    ],
    ["category", { category: "AI" }, [2]],
    ["status", { status: "draft" }, [3]],
    ["hot", { hot: true }, [3]],
    ["hidden false excludes hidden ones", { hidden: false }, [1, 2, 3]],
    ["domain includes subdomains but not lookalikes", { domain: "Example.com" }, [1, 2, 3]],
    ["conditions combine", { keywords: ["react"], hot: false }, [1, 2]],
  ])("filters by %s", (_, input, want) => {
    const { articles, truncated } = findPlacements(rows, {
      ...range,
      ...input,
    });

    expect(articles.map((a) => a.id)).toStrictEqual(want.map(id));
    expect(truncated).toBeFalsy();
  });

  it("matches a Japanese domain with the registered article", () => {
    const [first] = rows;
    const japanese = { ...first, url: "https://日本語.jp/post" };

    expect(findPlacements([japanese], { ...range, domain: "日本語.jp" }).articles).toStrictEqual([
      japanese,
    ]);
  });

  it.each([
    "https://example.com",
    "example.com/a",
    "example.com ",
    ".example.com",
    "*.example.com",
  ])("rejects a domain that is not a bare host: %s", (domain) => {
    expect(findRegisteredInput.safeParse({ ...range, domain }).success).toBeFalsy();
    expect(findRegisteredInput.safeParse({ ...range, domain: "example.com" }).success).toBeTruthy();
  });

  it("tells that it cut the rest beyond the limit", () => {
    expect(findPlacements(rows, { ...range, limit: 3 }).truncated).toBeTruthy();
  });
});
