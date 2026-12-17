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

export const activityCells = (index: DigestIndex, today: string, weeks: number) => {
  const end = Temporal.PlainDate.from(today);
  const start = end.subtract({ days: (end.dayOfWeek % 7) + (weeks - 1) * 7 });
  const counts = new Map(index.digests.map((d) => [d.entryDate, d.articleCount]));
  const dates = Array.from({ length: start.until(end).days + 1 }, (_, i) =>
    start.add({ days: i }).toString(),
  );
  const max = Math.max(0, ...dates.map((date) => counts.get(date) ?? 0));
  // backend の範囲は最新の公開日から数えるので、更新が途切れた後の日は範囲に入れない
  const latest = index.digests[0]?.entryDate;
  const cells = dates.map((date): ActivityCell => {
    const count = counts.get(date) ?? 0;
    return {
      date,
      count,
      level: count === 0 ? 0 : (levels[Math.ceil((count / max) * 4) - 1] ?? 4),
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
