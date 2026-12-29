import { describe, expect, it } from "vitest";
import { digest } from "#/shared/api";
import { readDigests } from "./read-digests";

const flags = { hot: false, repost: false, hidden: false, originalStatus: "published" } as const;
const child = (n: number) => ({
  ...flags,
  id: `1b2a2f3e-0000-4000-8000-${String(n).padStart(12, "0")}`,
  category: "開発技術",
  title: `記事 ${n}`,
  url: `https://example.com/${n}`,
});
const parent = (n: number, extra: object = {}) => ({
  ...child(n),
  listed: true,
  children: [],
  ...extra,
});
const posted = (day: number, articles: unknown[]) =>
  digest.parse({
    id: `0b2a2f3e-0000-4000-8000-${String(day).padStart(12, "0")}`,
    entryDate: `2026-10-${String(day).padStart(2, "0")}`,
    status: "published",
    articles,
  });

describe(readDigests, () => {
  it("reads the newest 7 days and tells which day to pass as to for the rest", () => {
    // 画面の state と同じく古い順
    const digests = Array.from({ length: 9 }, (_, i) => posted(i + 1, [parent(i + 1)]));

    const result = readDigests(digests, {});

    expect(result.digests.map((d) => d.entryDate)).toStrictEqual([
      "2026-10-09",
      "2026-10-08",
      "2026-10-07",
      "2026-10-06",
      "2026-10-05",
      "2026-10-04",
      "2026-10-03",
    ]);
    expect(result.next).toStrictEqual({ to: "2026-10-02" });
    expect(result.loaded).toStrictEqual({ from: "2026-10-01", to: "2026-10-09" });
  });

  it("marks reposts and hot articles as the page does and keeps concealed places empty", () => {
    const digests = [
      posted(1, [
        parent(1, { repost: true, hot: true, firstPublishedOn: "2026-09-01" }),
        parent(2, { hot: true }),
        { ...parent(3), concealed: true, children: [child(4)] },
      ]),
    ];

    expect(readDigests(digests, {}).digests[0]?.articles).toStrictEqual([
      expect.objectContaining({ id: child(1).id, repost: true, hot: false }),
      expect.objectContaining({ id: child(2).id, repost: false, hot: true }),
      {
        concealed: true,
        category: "開発技術",
        children: [
          {
            id: child(4).id,
            title: "記事 4",
            url: "https://example.com/4",
            category: "開発技術",
            hot: false,
          },
        ],
      },
    ]);
  });
});
