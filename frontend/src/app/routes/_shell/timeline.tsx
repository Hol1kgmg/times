import { createFileRoute } from "@tanstack/react-router";
import { PAGE_SIZE, TimelinePage, timelineSearch } from "#/pages/digest-timeline";
import { listPublishedDigests } from "#/shared/api";
import { SITE_NAME } from "#/shared/config/site";

export const Route = createFileRoute("/_shell/timeline")({
  validateSearch: timelineSearch,
  loaderDeps: ({ search: { date } }) => ({ date }),
  // 一覧は初回の loader の値から作るので、日付が変わったら作り直さないと読み直した分が出ない
  remountDeps: ({ search: { date } }) => ({ date }),
  // 一覧は loader の値で 1 回だけ作るので、残った値で開くと公開の切り替えが出ない
  gcTime: 0,
  // 日付ごとに取り直さず、範囲の 31 日分をまとめて読む (specs/016 FR-010)
  loader: async ({ deps: { date } }) =>
    await listPublishedDigests({ data: { limit: date === undefined ? PAGE_SIZE : 31 } }),
  head: () => ({ meta: [{ title: `#timeline | ${SITE_NAME}` }] }),
  component: TimelinePage,
});
