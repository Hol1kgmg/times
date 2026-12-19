import { useServerFn } from "@tanstack/react-start";
import type { Dispatch, SetStateAction } from "react";
import { autoTranslateTitle, fetchAnyLinkPreview, suggestCategory } from "#/shared/api";
import type { Category } from "#/shared/api";
import { draftTitle, fillTitle, MAX_DRAFTS, settleCategory } from "./board";
import type { Board, Loaded, Rejected } from "./board";
import { rethrowSessionExpired } from "./rethrow-session-expired";
import { translateTitles } from "./translate-titles";

export const rejectedText: Record<Rejected, string> = {
  duplicate: "その URL はもう入ってます",
  limit: `記事は ${MAX_DRAFTS} 件までです`,
};

export type Suggested = Category | null | "failed";

export const useAddUrl = (
  setBoard: Dispatch<SetStateAction<Board>>,
  setSuggesting: Dispatch<SetStateAction<number>>,
) => {
  const getPreview = useServerFn(fetchAnyLinkPreview);
  const suggest = useServerFn(suggestCategory);
  const autoTranslate = useServerFn(autoTranslateTitle);

  const load = async (link: string): Promise<Loaded> => {
    let title = "";
    let altTitle: string | null = null;
    try {
      const preview = await getPreview({ data: link });
      title = draftTitle(link, preview) ?? "";
      altTitle = preview?.altTitle ?? null;
    } catch (error) {
      rethrowSessionExpired(error);
      // 取れなかったときはタイトル空の候補として出し、手で入れてもらう
    }
    return await translateTitles(
      title,
      altTitle,
      async (t) => await autoTranslate({ data: { title: t } }),
    );
  };

  const settle = async (id: string, link: string, title: string): Promise<Suggested> => {
    const settled = (suggested: Suggested) => {
      setSuggesting((n) => n - 1);
      setBoard((b) => settleCategory(b, id, suggested === "failed" ? null : suggested));
      return suggested;
    };
    setSuggesting((n) => n + 1);
    try {
      // 訳したタイトルで分類したほうが当たるかは確かめていないので、原文で推定する (#110)
      return settled(await suggest({ data: { url: link, title } }));
    } catch (error) {
      settled("failed");
      rethrowSessionExpired(error);
      // 推定は補助で、失敗しても未分類から手で振り分けられる (FR-007)
      return "failed";
    }
  };

  const fill = async (id: string, link: string): Promise<Loaded> => {
    const loaded = await load(link);
    setBoard((b) => fillTitle(b, id, loaded));
    return loaded;
  };

  return { fill, settle };
};
