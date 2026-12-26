import { describe, expect, it } from "vitest";
import { emptyBoard } from "./board";
import { rowRejectionOf, saveRejectionOf } from "./row-rejection";

const repostable = (url: string) => ({
  url,
  title: url,
  category: "その他" as const,
  firstPublishedOn: "2026-01-01",
});

describe("保存を断られた行の印", () => {
  it("marks registered articles that could not become reposts, and the converted ones apart", () => {
    const rows = rowRejectionOf({
      reason: "url-already-registered",
      duplicateUrls: ["https://a.example/", "https://b.example/"],
      repostable: [repostable("https://b.example/")],
    });

    expect(rows).toStrictEqual({
      registered: new Set(["https://a.example/"]),
      converted: new Set(["https://b.example/"]),
      unavailable: new Set(),
    });
  });

  it("marks every article as unavailable when reposting itself was refused", () => {
    const rows = rowRejectionOf({
      reason: "repost-unavailable",
      duplicateUrls: ["https://a.example/"],
    });

    expect(rows.unavailable).toStrictEqual(new Set(["https://a.example/"]));
    expect(rows.registered.size + rows.converted.size).toBe(0);
  });
});

const refusedMessage = (repostableUrls: string[]) =>
  saveRejectionOf(
    {
      reason: "url-already-registered",
      duplicateUrls: ["https://a.example/", "https://b.example/"],
      repostable: repostableUrls.map(repostable),
    },
    emptyBoard(),
  ).message;

describe("保存を断られたときの直し方", () => {
  it("asks to remove articles only when some registered ones could not become reposts", () => {
    expect(refusedMessage(["https://b.example/"])).toContain("削除してください");
    expect(refusedMessage(["https://a.example/", "https://b.example/"])).toContain(
      "切り替えました",
    );
  });

  it("keeps the row marks and the board when only the date was refused", () => {
    expect(saveRejectionOf({ reason: "future-publish" }, emptyBoard())).toStrictEqual({
      message: "未来の日付は公開できません。日付を直すか、下書きで保存してください",
      date: "future-publish",
    });
  });
});
