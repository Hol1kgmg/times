import { useEffect } from "react";
import { defineTool, registerTool } from "#/shared/lib/webmcp";
import { listRegisteredDigests } from "../api/registered-digests";
import { findPlacements, findRegisteredInput, toPlacements } from "./placements";

// 下書き・非公開・隠した記事は HTML にも RSS にも出ず、ヘッドレスの AI が読む手段はツールだけ (adr/frontend/0014)
export const useArticleTools = (enabled: boolean) => {
  useEffect(() => {
    const controller = new AbortController();
    if (enabled) {
      void registerTool(
        defineTool({
          name: "find_registered_articles",
          description:
            "after と before の間 (どちらも含まない、366 日以内) の Digest に登録した記事を、Digest の状態 (status)・HOT・隠したか (hidden)・再掲載 (repost)・親 (parentId) の印付きで返す。下書き・非公開の Digest の記事と隠した記事も返る。検索語 (タイトルか URL)・カテゴリ・状態・HOT・hidden・ドメインで絞れる。truncated が true なら、期間を狭めるか条件を足して呼び直す",
          input: findRegisteredInput,
          annotations: { readOnlyHint: true, untrustedContentHint: true },
          execute: async (input) => {
            const digests = await listRegisteredDigests({
              data: { after: input.after, before: input.before },
            });
            return digests === undefined
              ? { error: "解析のロールでログインし直してください" }
              : JSON.stringify(findPlacements(toPlacements(digests), input));
          },
        }),
        controller.signal,
      );
    }
    return () => {
      controller.abort();
    };
  }, [enabled]);
};
