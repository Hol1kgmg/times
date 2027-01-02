import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Category } from "#/shared/api";
import { articleId, category } from "#/shared/api/schemas";
import type { CheckRow } from "./check";
import { categoryReport, judgedRows, thresholdReport } from "./report";

const row = (current: Category, choice: Category | "failed", probability = 0): CheckRow => ({
  id: articleId.parse("00000000-0000-4000-8000-000000000001"),
  title: "記事",
  url: "https://example.com",
  category: current,
  answer:
    choice === "failed"
      ? "failed"
      : {
          choice,
          probabilities: z
            .record(category, z.number())
            .parse(
              Object.fromEntries(category.options.map((c) => [c, c === choice ? probability : 0])),
            ),
        },
});

const rows = judgedRows([
  row("開発技術", "開発技術", 0.9),
  row("開発技術", "AI", 0.5),
  row("開発技術", "デザイン", 0.4),
  row("開発技術", "デザイン", 0.3),
  row("AI", "開発技術", 0.6),
  row("AI", "failed"),
]);

describe("しきい値ごとの見込み", () => {
  it("判定できた記事のうち、しきい値ちょうど以上にだけカテゴリが付く", () => {
    expect(thresholdReport(rows, 0.5)).toStrictEqual({
      assigned: { count: 3, total: 5 },
      agreed: { count: 1, total: 3 },
    });
  });
});

describe("カテゴリごとの一致", () => {
  it("今のカテゴリから見た割合と、AI の答えから見た割合を分け、多いズレ先を出す", () => {
    expect(categoryReport(rows, "開発技術")).toStrictEqual({
      found: { count: 1, total: 4 },
      correct: { count: 1, total: 2 },
      miss: { category: "デザイン", count: 2 },
    });
  });

  it("記事のないカテゴリにはズレ先を出さない", () => {
    expect(categoryReport(rows, "その他").miss).toBeUndefined();
  });
});
