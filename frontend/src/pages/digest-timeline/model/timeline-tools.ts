import { useEffect, useRef } from "react";
import type { Digest } from "#/shared/api";
import { findArticles, findArticlesInput } from "#/shared/lib/find-articles";
import { defineTool, registerTool } from "#/shared/lib/webmcp";
import { findShown, readDigests, readDigestsInput, showArticleInput } from "./read-digests";
import type { TitleHit } from "./timeline";

// adr/frontend/0014
export const useTimelineTools = (digests: Digest[], show: (hit: TitleHit) => void) => {
  // 読み足すたびに登録し直すと、呼ばれている途中のツールまで外れる
  const latest = useRef({ digests, show });
  useEffect(() => {
    latest.current = { digests, show };
  });
  useEffect(() => {
    const controller = new AbortController();
    void registerTool(
      defineTool({
        name: "read_digests",
        description:
          "z_times.dev のタイムラインに今読み込まれている Digest (日付ごとの記事リンク) を、新しい日から最大 7 日分読む。記事ごとにタイトル・URL・カテゴリ・HOT・概要・再掲載かどうかと、同じ話題の続報 (children) を返す。語を決めずに全体を眺めるときに使う。7 日より多ければ next.to を to に渡すと続きを読める。loaded は読み込み済みの期間で、その外の日の記事はない。",
        input: readDigestsInput,
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: (input) => JSON.stringify(readDigests(latest.current.digests, input)),
      }),
      controller.signal,
    );
    void registerTool(
      defineTool({
        name: "search_articles",
        description:
          "z_times.dev のタイムラインに今読み込まれている記事を、タイトルで探す。本文は探せない。keywords に複数の語 (類義語や英語) を渡すと、どれかを含む記事を広く探せる。当たった語が多い順、同じなら新しい順に返す。まだ読み込んでいない日付の記事は出ない。",
        input: findArticlesInput,
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute: (input) => JSON.stringify(findArticles(latest.current.digests, input)),
      }),
      controller.signal,
    );
    void registerTool(
      defineTool({
        name: "show_article",
        description:
          "z_times.dev のタイムラインで、指定した記事の行までスクロールしてフォーカスし、閲覧者に見せる。id と entryDate は read_digests か search_articles の返り値をそのまま渡す。",
        input: showArticleInput,
        execute: (input) => {
          const hit = findShown(latest.current.digests, input);
          if (hit === undefined) {
            return {
              error: `読み込み済みの ${input.entryDate} の Digest に、この id の記事はありません。read_digests か search_articles で id と entryDate を確かめてください`,
            };
          }
          latest.current.show(hit);
          return "記事を表示しました";
        },
      }),
      controller.signal,
    );
    return () => {
      controller.abort();
    };
  }, []);
};
