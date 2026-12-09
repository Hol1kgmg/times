import { useEffect, useRef } from "react";
import type { Digest } from "#/shared/api";
import { findArticles, findArticlesInput } from "#/shared/lib/find-articles";
import { defineTool, registerTool } from "#/shared/lib/webmcp";

// adr/frontend/0014
export const useSearchArticlesTool = (digests: Digest[]) => {
  // 読み足すたびに登録し直すと、呼ばれている途中のツールまで外れる
  const latest = useRef(digests);
  useEffect(() => {
    latest.current = digests;
  });
  useEffect(() => {
    const controller = new AbortController();
    void registerTool(
      defineTool({
        name: "search_articles",
        description:
          "z_times.dev のタイムラインに今読み込まれている記事を、タイトルで探す。本文は探せない。keywords に複数の語 (類義語や英語) を渡すと、どれかを含む記事を広く探せる。当たった語が多い順、同じなら新しい順に返す。まだ読み込んでいない日付の記事は出ない。",
        input: findArticlesInput,
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: (input) => JSON.stringify(findArticles(latest.current, input)),
      }),
      controller.signal,
    );
    return () => {
      controller.abort();
    };
  }, []);
};
