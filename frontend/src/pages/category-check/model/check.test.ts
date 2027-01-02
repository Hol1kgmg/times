import { describe, expect, it } from "vitest";
import { z } from "zod";
import { articleId, category } from "#/shared/api/schemas";
import type { Category } from "#/shared/api";
import {
  applyStateOf,
  isQuotaExhausted,
  isTooLong,
  nextSort,
  sortRows,
  stateOf,
  toPercent,
} from "./check";
import type { CheckRow } from "./check";

const row = (n: number, choice: Category | "failed", probability = 0): CheckRow => ({
  id: articleId.parse(`00000000-0000-4000-8000-${String(n).padStart(12, "0")}`),
  title: `記事 ${n}`,
  url: `https://example.com/${n}`,
  category: "開発技術",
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

describe("期間の長さ", () => {
  it("両端を含めて 366 日までにする", () => {
    expect(isTooLong({ from: "2025-01-01", to: "2026-01-01" })).toBeFalsy();
    expect(isTooLong({ from: "2025-01-01", to: "2026-01-02" })).toBeTruthy();
  });
});

describe("確率の表示", () => {
  it.each([
    ["しきい値に届かない確率を、届いた数字に見せない", 0.706, 70],
    ["ちょうどの確率は小数の誤差で 1 減らさない", 0.57, 57],
  ] as const)("%s", (_, probability, expected) => {
    expect(toPercent(probability)).toBe(expected);
  });
});

describe("判定の結果の分け方", () => {
  it.each([
    ["しきい値ちょうどでズレていれば反映の対象", row(1, "AI", 0.5), "target"],
    ["しきい値に届かなければ反映しない", row(1, "AI", 0.49), "below"],
    ["今と同じカテゴリなら、確率が低くても一致", row(1, "開発技術", 0.3), "same"],
    ["判定に失敗した記事は反映しない", row(1, "failed"), "failed"],
    [
      "反映した後も、判定の結果は変わらない",
      { ...row(1, "AI", 0.9), applied: "applied" },
      "target",
    ],
  ] as const)("%s", (_, target, expected) => {
    expect(stateOf(target, 0.5)).toBe(expected);
  });

  it.each([
    ["対象の記事は反映を待つ", row(1, "AI", 0.9), "pending"],
    ["対象でない記事は反映しない", row(1, "AI", 0.4), "none"],
    ["反映した記事は再び対象にしない", { ...row(1, "AI", 0.9), applied: "applied" }, "applied"],
    [
      "断られた記事は再び対象にしない",
      { ...row(1, "AI", 0.9), applied: "category-changed" },
      "rejected",
    ],
  ] as const)("%s", (_, target, expected) => {
    expect(applyStateOf(target, 0.5)).toBe(expected);
  });

  it("並びの向きによらず、判定できなかった記事を最後に置く", () => {
    const rows = [row(1, "failed"), row(2, "AI", 0.4), row(3, "AI", 0.9)];
    const titles = (descending: boolean) =>
      sortRows(rows, { key: "AI", descending }, 0.5).map((r) => r.title);

    expect(titles(false)).toStrictEqual(["記事 2", "記事 3", "記事 1"]);
    expect(titles(true)).toStrictEqual(["記事 3", "記事 2", "記事 1"]);
  });
});

describe("見出しを押したときの並び", () => {
  it("カテゴリは確率の高い順から始まり、3 回目で最初の並びに戻る", () => {
    const first = nextSort(undefined, "AI");
    const second = nextSort(first, "AI");

    expect([first, second, nextSort(second, "AI")]).toStrictEqual([
      { key: "AI", descending: true },
      { key: "AI", descending: false },
      undefined,
    ]);
  });
});

describe(isQuotaExhausted, () => {
  it("無料枠切れは番号でも文言でも見分け、一時的な混雑とは区別する", () => {
    expect(isQuotaExhausted(new Error("3036: Account limited"))).toBeTruthy();
    expect(
      isQuotaExhausted(new Error("you have used up your daily free allocation of 10,000 neurons")),
    ).toBeTruthy();
    expect(isQuotaExhausted(new Error("3040: Capacity temporarily exceeded"))).toBeFalsy();
  });
});
