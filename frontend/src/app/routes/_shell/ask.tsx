import { createFileRoute } from "@tanstack/react-router";
import { AskPage } from "#/pages/ask";
import { loadTimeline } from "#/shared/api";
import { SITE_NAME } from "#/shared/config/site";

export const Route = createFileRoute("/_shell/ask")({
  // タイムラインと結果を共有せず、開くたびに公開の切り替えを読み直す
  gcTime: 0,
  loader: async () => {
    const { digests } = await loadTimeline({ data: {} });
    return { digests };
  },
  head: () => ({ meta: [{ title: `#ask | ${SITE_NAME}` }] }),
  component: AskPage,
});
