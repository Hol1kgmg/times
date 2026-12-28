import { describe, expect, it } from "vitest";
import { visibleArticle } from "#/shared/api";
import { countArticles, groupByCategory } from "./group-by-category";

const make = (id: string, category: string, title: string, hot = false) =>
  visibleArticle.parse({
    id,
    category,
    hot,
    repost: false,
    hidden: false,
    listed: true,
    originalStatus: "published",
    title,
    url: `https://x.example/${title}`,
    children: [],
  });

describe(countArticles, () => {
  it("counts a parent split across categories once, and leaves out concealed parents", () => {
    const url = "https://x.example/p";

    expect(
      countArticles([
        { url, children: [{}] },
        { url, children: [{}, {}] },
        { concealed: true, children: [{}] },
      ]),
    ).toBe(5);
  });
});

describe(groupByCategory, () => {
  it("orders categories by the fixed order and drops empty ones", () => {
    const items = [
      make("0b2a2f3e-0000-4000-8000-000000000001", "その他", "c"),
      make("0b2a2f3e-0000-4000-8000-000000000002", "セキュリティ", "a"),
      make("0b2a2f3e-0000-4000-8000-000000000003", "その他", "d"),
    ];

    expect(
      groupByCategory(items).map(([name, articles]) => [name, articles.map((a) => a.title)]),
    ).toStrictEqual([
      ["セキュリティ", ["a"]],
      ["その他", ["c", "d"]],
    ]);
  });

  it("returns nothing for no articles", () => {
    expect(groupByCategory([])).toStrictEqual([]);
  });
});
