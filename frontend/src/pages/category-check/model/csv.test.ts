import { describe, expect, it } from "vitest";
import { articleId, category } from "#/shared/api/schemas";
import type { Category } from "#/shared/api";
import type { CheckRow } from "./check";
import { toCsv } from "./csv";

const none: Record<Category, number> = {
  セキュリティ: 0,
  開発技術: 0,
  デザイン: 0,
  AI: 0,
  "チーム・キャリア": 0,
  "面白そうなツール・サービス": 0,
  その他: 0,
};

const row = (over: Partial<CheckRow> = {}): CheckRow => ({
  id: articleId.parse("00000000-0000-4000-8000-000000000001"),
  title: "記事",
  url: "https://example.com/",
  category: "開発技術",
  answer: { choice: "AI", probabilities: { ...none, AI: 0.505 } },
  ...over,
});

const lineOf = (over: Partial<CheckRow>, threshold = 0.5) =>
  toCsv([row(over)], threshold).split("\r\n")[1];

describe(toCsv, () => {
  it("starts with a BOM and a header, and gives each article one CRLF line", () => {
    const csv = toCsv([row(), row()], 0.5);

    expect(csv.startsWith('\uFEFF"URL","タイトル",')).toBeTruthy();
    expect(csv.split("\r\n")).toHaveLength(4);
  });

  it("keeps quotes and line breaks inside one value", () => {
    expect(lineOf({ title: 'a "b"\nc' })).toContain('"a ""b""\nc"');
  });

  it.each(["=1+1", "+1", "-1", "@a", "＝1+1", "＋1", "－1", "＠a", "\ta", "\ra", "\na"])(
    "does not let the title %j run as a formula",
    (title) => {
      expect(lineOf({ title })).toContain(`"'${title}"`);
    },
  );

  it("assigns the category at exactly the threshold and leaves it unsorted below", () => {
    expect(lineOf({}, 0.505)).toContain('"開発技術","AI","AI"');
    expect(lineOf({}, 0.51)).toContain('"開発技術","AI","未分類"');
  });

  it("writes probabilities without rounding", () => {
    expect(lineOf({})).toContain('"0.505"');
  });

  it("keeps an article that could not be judged, with empty answers", () => {
    const empty = ',""'.repeat(2 + category.options.length);

    expect(lineOf({ answer: "failed" })).toBe(
      `"https://example.com/","記事","開発技術"${empty},"できず","",""`,
    );
  });

  it("tells applied articles from rejected ones with the reason", () => {
    expect(lineOf({ applied: "applied" })).toMatch(/"できた","済み",""$/u);
    expect(lineOf({ applied: "category-changed" })).toMatch(/"できた","できず","ほかで変更済み"$/u);
  });
});
