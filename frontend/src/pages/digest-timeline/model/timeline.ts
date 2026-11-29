import { z } from "zod";
import { TIMELINE_PAGE_SIZE } from "#/shared/api";
import type { Digest, TimelineNotice } from "#/shared/api";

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

export const noticeMessage: Record<TimelineNotice | "unreadable", string> = {
  unreadable: "日付は YYYY-MM-DD の形で入れてください。最新の記事を表示してます",
  missing: "その日の Digest はないです。最新の記事を表示してます",
  outOfRange: "見られるのは最新から 1 か月分です。最新の記事を表示してます",
};
