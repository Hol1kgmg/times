import { describe, expect, it } from "vitest";
import { digest } from "#/shared/api";
import { findArticles, findArticlesInput } from "./find-articles";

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
const posted = (n: number, articles: unknown[]) =>
  digest.parse({
    id: `0b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`,
    entryDate: `2026-10-${String(n).padStart(2, "0")}`,
    status: "published",
    articles,
  });

const urls = (r: ReturnType<typeof findArticles>) => r.articles.map((a) => a.url);

describe(findArticles, () => {
  it("matches a title that contains any one of the keywords", () => {
    const digests = [
      posted(1, [parent(1, "OAuth 入門"), parent(2, "認証の基本"), parent(3, "料理")]),
    ];

    expect(urls(findArticles(digests, { keywords: ["oauth", "認証"] }))).toStrictEqual([
      "https://example.com/1",
      "https://example.com/2",
    ]);
  });

  it("keeps articles matching more keywords within the limit and tells that it cut the rest", () => {
    const digests = [
      posted(2, [parent(1, "React tips")]),
      posted(1, [parent(2, "React hooks tips")]),
    ];

    expect(findArticles(digests, { keywords: ["react", "hooks"], limit: 1 })).toStrictEqual({
      articles: [expect.objectContaining({ url: "https://example.com/2" })],
      truncated: true,
    });
  });

  it("returns children of a concealed parent but not the parent", () => {
    const concealed = { ...parent(1, ""), concealed: true, children: [child(2, "React tips")] };

    expect(urls(findArticles([posted(1, [concealed])], { keywords: ["react"] }))).toStrictEqual([
      "https://example.com/2",
    ]);
  });

  it("leaves out reposts and hidden articles so each article comes once", () => {
    const digests = [
      posted(2, [
        {
          ...parent(1, "React tips"),
          repost: true,
          listed: false,
          children: [child(2, "React 19")],
        },
        { ...parent(3, "React hooks"), hidden: true },
      ]),
      posted(1, [parent(1, "React tips")]),
    ];

    expect(findArticles(digests, { keywords: ["react"] }).articles).toStrictEqual([
      expect.objectContaining({ url: "https://example.com/2", entryDate: "2026-10-02" }),
      expect.objectContaining({ url: "https://example.com/1", entryDate: "2026-10-01" }),
    ]);
  });

  it("tells which parent a child continues and whether it is hot", () => {
    const digests = [
      posted(1, [
        { ...parent(1, "React tips"), children: [{ ...child(2, "React 19"), hot: true }] },
      ]),
    ];

    expect(findArticles(digests, { keywords: ["react 19"] }).articles).toStrictEqual([
      expect.objectContaining({
        url: "https://example.com/2",
        hot: true,
        parentId: "1b2a2f3e-0000-4000-8000-000000000001",
      }),
    ]);
  });

  it("does not return a repost whose first listing is outside the digests the viewer can read", () => {
    const repost = { ...parent(1, "React tips"), repost: true, listed: false };

    expect(findArticles([posted(2, [repost])], { keywords: ["react"] }).articles).toStrictEqual([]);
  });
});

describe("the article search input", () => {
  it("rejects keywords that are all blank", () => {
    expect(findArticlesInput.safeParse({ keywords: [" ", ""] }).success).toBeFalsy();
  });
});
