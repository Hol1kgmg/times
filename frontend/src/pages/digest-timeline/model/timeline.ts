import { z } from "zod";
import { TIMELINE_PAGE_SIZE } from "#/shared/api";
import type { Category, Digest, TimelineNotice } from "#/shared/api";

const isoDate = z.iso.date();

// 共有された URL の日付が壊れていても、エラーにせず最新で開き、形式が違うことだけ伝える (specs/016 FR-005)
export const timelineSearch = z
  .object({ date: z.string().optional().catch(undefined) })
  .transform(({ date }) =>
    date === undefined || isoDate.safeParse(date).success
      ? { date }
      : { date: undefined, unreadable: true as const },
  );

export interface Timeline {
  digests: Digest[];
  olderDone: boolean;
  newerDone: boolean;
}

// 届く一覧は新しい順で、画面はチャットログとして古い順に積む
export const startTimeline = ({ digests, olderDone, newerDone }: Timeline): Timeline => ({
  digests: digests.toReversed(),
  olderDone,
  newerDone,
});

export const prependOlder = (timeline: Timeline, page: Digest[]): Timeline => ({
  ...timeline,
  digests: [...page.toReversed(), ...timeline.digests],
  olderDone: page.length < TIMELINE_PAGE_SIZE,
});

export const appendNewer = (timeline: Timeline, page: Digest[]): Timeline => ({
  ...timeline,
  digests: [...timeline.digests, ...page.toReversed()],
  newerDone: page.length < TIMELINE_PAGE_SIZE,
});

export interface TitleHit {
  entryDate: string;
  url: string;
  title: string;
  category: Category;
}

export const findByTitle = (digests: Digest[], q: string): TitleHit[] => {
  const needle = q.trim().toLowerCase();
  if (needle === "") {
    return [];
  }
  return digests.toReversed().flatMap(({ entryDate, articles }) =>
    articles
      .flatMap((a) => (a.concealed === true ? a.children : [a, ...a.children]))
      // 再掲載の親は子のカテゴリごとに出るので、結果には 1 回だけ出す (specs/018 Revision 6)
      .filter((a, i, all) => all.findIndex((b) => b.url === a.url) === i)
      .filter((a) => a.title.toLowerCase().includes(needle))
      .map(({ url, title, category }) => ({ entryDate, url, title, category })),
  );
};

export const noticeMessage: Record<TimelineNotice | "unreadable", string> = {
  unreadable: "日付は YYYY-MM-DD の形で入れてください。最新の記事を表示してます",
  missing: "その日の Digest はありません。最新の記事を表示してます",
  outOfRange: "見られるのは最新から 1 か月分です。最新の記事を表示してます",
};

export const placementAfterSearch = (
  pick: Pick<TitleHit, "entryDate" | "url"> | undefined,
  entryDate: string,
  url: string,
) => (pick?.entryDate === entryDate && pick.url === url ? "timeline_search" : "timeline");

// 到達率 (選んだ記事のクリック ÷ 検索の利用) が 1 を超えないよう、選んだ記事の 2 回目からは数えない
export const openAfterSearch = <P extends Pick<TitleHit, "entryDate" | "url">>(
  unopened: P | undefined,
  entryDate: string,
  url: string,
): { placement: ReturnType<typeof placementAfterSearch>; unopened: P | undefined } => {
  const placement = placementAfterSearch(unopened, entryDate, url);
  return { placement, unopened: placement === "timeline_search" ? undefined : unopened };
};
