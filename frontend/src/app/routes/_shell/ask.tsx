import { createFileRoute } from "@tanstack/react-router";
import { AskPage, askSearch } from "#/pages/ask";
import { loadTimeline } from "#/shared/api";
import { SITE_NAME } from "#/shared/config/site";

export const Route = createFileRoute("/_shell/ask")({
  validateSearch: askSearch,
  // タイムラインと結果を共有せず、開くたびに公開の切り替えを読み直す
  gcTime: 0,
  // ?session= を変えるたびに読み直すと、記事の取得を待ってから一覧とやりとりを滑らせることになる
  shouldReload: false,
  loader: async () => {
    const { digests } = await loadTimeline({ data: {} });
    return { digests };
  },
  head: () => ({ meta: [{ title: `#ask | ${SITE_NAME}` }] }),
  component: AskPage,
});
