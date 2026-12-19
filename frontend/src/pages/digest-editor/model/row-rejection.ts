import type { Rejection } from "../api/rejection-of";
import { convertToReposts, restoreHidden } from "./board";
import type { Board } from "./board";

// 再掲載に切り替えた URL は直す必要がないので、登録済みの印から外す
export const rowRejectionOf = (rejected: Extract<Rejection, { duplicateUrls: string[] }>) => {
  const converted = new Set(
    rejected.reason === "url-already-registered" ? rejected.repostable.map((r) => r.url) : [],
  );
  return {
    registered: new Set(
      rejected.reason === "url-already-registered"
        ? rejected.duplicateUrls.filter((u) => !converted.has(u))
        : [],
    ),
    converted,
    unavailable: new Set(rejected.reason === "repost-unavailable" ? rejected.duplicateUrls : []),
  };
};

export type DateRejection = Extract<
  Rejection,
  { reason: "digest-already-exists" | "future-publish" }
>["reason"];

// どの行かは行の印で示すので、message は直し方だけを伝える。自動では保存し直さず、直した行を見てから保存してもらう
export interface SaveRejection {
  message: string;
  rows?: ReturnType<typeof rowRejectionOf>;
  board?: (b: Board) => Board;
  date?: DateRejection;
}

export const saveRejectionOf = (rejected: Rejection, before: Board): SaveRejection => {
  switch (rejected.reason) {
    case "url-already-registered": {
      const { repostable } = rejected;
      return {
        message:
          repostable.length < rejected.duplicateUrls.length
            ? "登録済みの記事が含まれてます。印の付いた記事を削除してください"
            : "登録済みの記事を再掲載に切り替えました。確かめてから保存してください",
        rows: rowRejectionOf(rejected),
        board: (b) => convertToReposts(b, repostable),
      };
    }
    case "repost-unavailable": {
      return {
        message: "再掲載できない記事が含まれてます。印の付いた記事を削除してください",
        rows: rowRejectionOf(rejected),
      };
    }
    case "parent-has-children": {
      return {
        message:
          "子がほかの日にいる記事は外せないので、隠した行に戻しました。確かめてから保存してください",
        board: (b) => restoreHidden(b, rejected.hideable, before),
      };
    }
    // 日付で断られたときは URL を確かめる前に止まっているので、前の行の印を残す
    case "digest-already-exists": {
      return {
        message: "その日の Digest は登録済みです。日付を変えてください",
        date: rejected.reason,
      };
    }
    case "future-publish": {
      return {
        message: "未来の日付は公開できません。日付を直すか、下書きで保存してください",
        date: rejected.reason,
      };
    }
    default: {
      return rejected satisfies never;
    }
  }
};
