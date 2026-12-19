// 既定の入口は実行環境の Temporal を優先し、Workers が壊れた Temporal を出した障害 (2026-07) を踏む
import { Temporal } from "temporal-polyfill/implementation";
import type { DigestIndex } from "#/shared/api/schemas";
import { formatEntryDate } from "#/shared/lib/entry-date";

export type ActivityLevel = 0 | 1 | 2 | 3 | 4;

export interface ActivityCell {
  date: string;
  count: number;
  level: ActivityLevel;
  inRange: boolean;
}

const levels = [1, 2, 3, 4] as const;

// 最大で割ると突出した 1 日のほかが全部薄くなるので、記事のある日の四分位で分ける
const levelOf = (count: number, quartiles: number[]): ActivityLevel =>
  count === 0 ? 0 : (levels[quartiles.filter((q) => count > q).length] ?? 4);

export const activityCells = (index: DigestIndex, today: string, weeks: number) => {
  const end = Temporal.PlainDate.from(today);
  const start = end.subtract({ days: (end.dayOfWeek % 7) + (weeks - 1) * 7 });
  const counts = new Map(index.digests.map((d) => [d.entryDate, d.articleCount]));
  const dates = Array.from({ length: start.until(end).days + 1 }, (_, i) =>
    start.add({ days: i }).toString(),
  );
  const sorted = dates
    .map((date) => counts.get(date) ?? 0)
    .filter((count) => count > 0)
    .toSorted((a, b) => a - b);
  const quartiles = [0.25, 0.5, 0.75].map((p) => sorted[Math.ceil(p * sorted.length) - 1] ?? 0);
  // backend の範囲は最新の公開日から数えるので、更新が途切れた後の日は範囲に入れない
  const latest = index.digests[0]?.entryDate;
  const cells = dates.map((date): ActivityCell => {
    const count = counts.get(date) ?? 0;
    return {
      date,
      count,
      level: levelOf(count, quartiles),
      inRange:
        index.since !== undefined && latest !== undefined && date >= index.since && date <= latest,
    };
  });
  const active = cells.filter((c) => c.count > 0);
  return {
    cells,
    total: { days: active.length, articles: active.reduce((sum, c) => sum + c.count, 0) },
  };
};

export const cellSummary = (cell: ActivityCell) => `${formatEntryDate(cell.date)} ${cell.count} 件`;

// 範囲は枠で見せているので、読み上げにだけ言葉で足す
export const cellLabel = (cell: ActivityCell) =>
  `${cellSummary(cell)}${cell.inRange ? "" : "、公開範囲の外"}`;
