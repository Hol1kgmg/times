import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { digestIndex } from "#/shared/api/schemas";
import { activityCells, cellLabel } from "./activity-cells";

const index = (digests: [string, number][], since?: string) =>
  digestIndex.parse({
    digests: digests.map(([entryDate, articleCount], i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
      entryDate,
      articleCount,
    })),
    since,
  });

// 2026-12-16 は水曜
const today = "2026-12-16";
const cellOn = (cells: ReturnType<typeof activityCells>["cells"], date: string) =>
  cells.find((c) => c.date === date);

describe(activityCells, () => {
  it("ends the last column at today and starts N-1 weeks before this week's Sunday", () => {
    const { cells } = activityCells(index([]), today, 3);

    expect(cells.slice(-4).map((c) => c.date)).toStrictEqual([
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
    ]);
    expect(cells[0]?.date).toBe("2026-11-29");
    expect(cells).toHaveLength(18);
  });

  it("leaves out digests older than the shown weeks", () => {
    const { cells, total } = activityCells(index([["2026-11-28", 5]], "2026-01-01"), today, 3);

    expect(cellOn(cells, "2026-11-28")).toBeUndefined();
    expect(total).toStrictEqual({ days: 0, articles: 0 });
  });

  it("maps article counts to quartiles of days with articles, so one busy day does not fade the rest", () => {
    const { cells } = activityCells(
      index(
        [
          ["2026-12-16", 40],
          ["2026-12-15", 3],
          ["2026-12-14", 2],
          ["2026-12-13", 1],
        ],
        "2026-12-01",
      ),
      today,
      1,
    );

    expect(cells.map((c) => c.level)).toStrictEqual([1, 2, 3, 4]);
  });

  it("marks only days from the public timeline's start to the latest published day as in range", () => {
    const { cells } = activityCells(
      index(
        [
          ["2026-12-15", 2],
          ["2026-12-13", 4],
        ],
        "2026-12-14",
      ),
      today,
      1,
    );

    expect(cells.map((c) => c.inRange)).toStrictEqual([false, true, true, false]);
    expect(activityCells(index([]), today, 1).cells.some((c) => c.inRange)).toBeFalsy();
  });

  it("totals the days with articles and their articles", () => {
    const { total } = activityCells(
      index(
        [
          ["2026-12-16", 3],
          ["2026-12-14", 2],
        ],
        "2026-12-01",
      ),
      today,
      1,
    );

    expect(total).toStrictEqual({ days: 2, articles: 5 });
  });
});

describe(cellLabel, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-16T03:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the date and count, adding when the day is outside the public range", () => {
    expect(cellLabel({ date: "2026-12-17", count: 12, level: 4, inRange: true })).toBe(
      "12月17日(木) 12 件",
    );
    expect(cellLabel({ date: "2026-12-13", count: 0, level: 0, inRange: false })).toBe(
      "12月13日(日) 0 件、公開範囲の外",
    );
  });
});
