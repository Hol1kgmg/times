import { useServerFn } from "@tanstack/react-start";
import type { Dispatch, SetStateAction } from "react";
import { autoTranslateTitle, fetchAnyLinkPreview, suggestCategory } from "#/shared/api";
import type { Category } from "#/shared/api";
import type { LinkResult } from "#/shared/lib/parse-link-preview";
import {
  draftTitle,
  emptyTitle,
  MAX_DRAFTS,
  settleCategory,
  settleLink,
  withoutSlash,
} from "./board";
import type { Board, Loaded, Rejected } from "./board";
import { rethrowSessionExpired } from "./rethrow-session-expired";
import { translateTitles } from "./translate-titles";

export const rejectedText: Record<Rejected, string> = {
  duplicate: "その URL はもう入ってます",
  limit: `記事は ${MAX_DRAFTS} 件までです`,
};

export type Suggested = Category | null | "failed" | "missing";

type GetPreview = (link: string) => Promise<LinkResult>;

type Checked = LinkResult & Pick<Loaded, "slashless"> & { error?: unknown };

// / の有無だけ違う URL を同じ記事として登録できるよう、/ なしで開けるなら / なしにそろえる
const checkLink = async (link: string, getPreview: GetPreview): Promise<Checked> => {
  const bare = withoutSlash(link);
  let needsSlash = false;
  try {
    if (bare !== link) {
      const result = await getPreview(bare);
      if (!result.missing) {
        return { ...result, slashless: true };
      }
      needsSlash = true;
    }
    return await getPreview(link);
  } catch (error) {
    return { preview: null, missing: false, error, ...(!needsSlash && { slashless: true }) };
  }
};

// 投げると / の要否が呼び出し側に伝わらないので、ログイン切れは結果に入れて返す
type LoadResult = Loaded & { expired?: unknown };

export const loadLink = async (
  link: string,
  getPreview: GetPreview,
  translate: (title: string) => Promise<string | null>,
): Promise<LoadResult> => {
  const { preview, missing, slashless, error } = await checkLink(link, getPreview);
  if (missing) {
    // 存在しないページのタイトルを手で入れさせないので、訳すものもない
    return { source: { title: "", translation: null }, missing: true };
  }
  try {
    // ほかの失敗はタイトル空の候補として出し、手で入れてもらう
    rethrowSessionExpired(error);
    const titles = await translateTitles(
      draftTitle(link, preview) ?? "",
      preview?.altTitle ?? null,
      translate,
    );
    return { ...titles, ...(slashless && { slashless }) };
  } catch (error_) {
    return { source: emptyTitle.source, expired: error_, ...(slashless && { slashless }) };
  }
};

export const fillLink = async (
  id: string,
  link: string,
  load: () => Promise<LoadResult>,
  setBoard: (f: (b: Board) => Board) => void,
): Promise<Loaded> => {
  const { expired, ...loaded } = await load();
  // ログイン切れで抜けても、取得中の表示を残さない
  setBoard((b) => settleLink(b, id, link, loaded));
  rethrowSessionExpired(expired);
  return loaded;
};

export const suggestFor = async (
  link: string,
  { source, missing }: Loaded,
  suggest: (article: { url: string; title: string }) => Promise<Category | null>,
): Promise<Suggested> => {
  if (missing === true) {
    return "missing";
  }
  try {
    // 訳したタイトルで分類したほうが当たるかは確かめていないので、原文で推定する (#110)
    return await suggest({ url: link, title: source.title });
  } catch (error) {
    rethrowSessionExpired(error);
    // 推定は補助で、失敗しても未分類から手で振り分けられる (FR-007)
    return "failed";
  }
};

export const useAddUrl = (
  setBoard: Dispatch<SetStateAction<Board>>,
  setSuggesting: Dispatch<SetStateAction<number>>,
) => {
  const getPreview = useServerFn(fetchAnyLinkPreview);
  const suggest = useServerFn(suggestCategory);
  const autoTranslate = useServerFn(autoTranslateTitle);

  const settle = async (id: string, link: string, loaded: Loaded): Promise<Suggested> => {
    const settled = (suggested: Suggested) => {
      setSuggesting((n) => n - 1);
      setBoard((b) =>
        settleCategory(b, id, suggested === "failed" || suggested === "missing" ? null : suggested),
      );
      return suggested;
    };
    setSuggesting((n) => n + 1);
    try {
      return settled(await suggestFor(link, loaded, async (data) => await suggest({ data })));
    } catch (error) {
      settled("failed");
      throw error;
    }
  };

  const fill = async (id: string, link: string): Promise<Loaded> =>
    await fillLink(
      id,
      link,
      async () =>
        await loadLink(
          link,
          async (l) => await getPreview({ data: l }),
          async (t) => await autoTranslate({ data: { title: t } }),
        ),
      setBoard,
    );

  // 直した URL で見つかっても AI の処理は始めない。編集ではタイトルを人が入れているため
  const recheck = async (id: string, link: string) => {
    // ログイン切れも含め、分からないときは印を外す。見つからないと言い切れず、切れたことは保存で知らせるため
    const { preview, missing, slashless } = await checkLink(
      link,
      async (l) => await getPreview({ data: l }),
    );
    setBoard((b) =>
      settleLink(b, id, link, {
        source: { title: draftTitle(link, preview) ?? "", translation: null },
        ...(missing && { missing }),
        ...(slashless && { slashless }),
      }),
    );
  };

  return { fill, settle, recheck };
};
