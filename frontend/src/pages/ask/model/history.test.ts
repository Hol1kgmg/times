import { describe, expect, it } from "vitest";
import { digest } from "#/shared/api";
import type { StoredExchange } from "./history";
import { addExchange, HISTORY_MAX, parseHistory, resolvePicks, withStored } from "./history";

const ARTICLE = "1b2a2f3e-0000-4000-8000-000000000001";

const exchange = (n: number) => ({
  id: `0c2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`,
  askedAt: "2026-12-10T05:05:00.000Z",
  question: `悩み ${n}`,
  picks: [{ articleId: ARTICLE, entryDate: "2026-10-01", reason: "近いからです" }],
});

const full = (): StoredExchange[] =>
  parseHistory(Array.from({ length: HISTORY_MAX }, (_, i) => exchange(i + 1)));

const next: StoredExchange = { ...exchange(99), picks: [] };

describe("履歴", () => {
  it("形の合わないやりとりだけを捨て、ほかの履歴は残す", () => {
    const history = parseHistory([
      exchange(1),
      { ...exchange(2), question: "" },
      "壊れた",
      exchange(3),
    ]);

    expect(history.map((x) => x.question)).toStrictEqual(["悩み 1", "悩み 3"]);
  });

  it("上限を超えて残っていた履歴は、新しい方から上限の件数だけ読む", () => {
    const history = parseHistory(
      Array.from({ length: HISTORY_MAX + 5 }, (_, i) => exchange(i + 1)),
    );

    expect(history).toHaveLength(HISTORY_MAX);
    expect(history[0]?.question).toBe("悩み 6");
  });

  it("同じ ID のやりとりが重なって残っていたら、後に残った方だけを読む", () => {
    const history = parseHistory([exchange(1), exchange(2), { ...exchange(1), question: "後" }]);

    expect(history.map((x) => x.question)).toStrictEqual(["悩み 2", "後"]);
  });

  it("いっぱいで古いものを消さない設定なら、新しいやりとりを残さず既存も変えない", () => {
    const history = full();

    expect(addExchange(history, next, false)).toStrictEqual({ history, saved: false });
  });

  it("いっぱいで古いものを消す設定なら、いちばん古い 1 件と入れ替える", () => {
    const { history, saved } = addExchange(full(), next, true);

    expect(saved).toBeTruthy();
    expect(history).toHaveLength(HISTORY_MAX);
    expect(history[0]?.question).toBe("悩み 2");
    expect(history.at(-1)?.question).toBe("悩み 99");
  });

  it("書く前に読み直すと、別のタブが残した分と消した分に合わせ、この画面にだけある行は残す", () => {
    const stored = parseHistory([exchange(1), exchange(2)]);
    const onScreen = [
      ...parseHistory([exchange(3), exchange(1)]).map((x) => ({ ...x, saved: true })),
      { ...next, saved: false },
    ];

    expect(withStored(stored, onScreen).map((x) => x.question)).toStrictEqual([
      "悩み 1",
      "悩み 2",
      "悩み 99",
    ]);
  });

  it("読み込んだ範囲にない推薦は欠けたまま、件数と順を変えない", () => {
    const digests = [
      digest.parse({
        id: "0b2a2f3e-0000-4000-8000-000000000001",
        entryDate: "2026-10-01",
        status: "published",
        articles: [
          {
            id: ARTICLE,
            category: "開発技術",
            hot: false,
            repost: false,
            hidden: false,
            listed: true,
            originalStatus: "published",
            title: "React tips",
            url: "https://example.com/1",
            children: [],
          },
        ],
      }),
    ];
    const [stored] = parseHistory([
      {
        ...exchange(1),
        picks: [
          { articleId: ARTICLE, entryDate: "2020-01-01", reason: "前の掲載" },
          { articleId: ARTICLE, entryDate: "2026-10-01", reason: "今の掲載" },
        ],
      },
    ]);
    const resolved = resolvePicks(stored?.picks ?? [], digests);

    expect(resolved.map((p) => [p.reason, p.article?.title])).toStrictEqual([
      ["前の掲載", undefined],
      ["今の掲載", "React tips"],
    ]);
  });
});
