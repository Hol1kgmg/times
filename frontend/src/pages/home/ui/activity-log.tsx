import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { GridList, GridListItem } from "react-aria-components";
// 既定の入口は実行環境の Temporal を優先し、Workers が壊れた Temporal を出した障害 (2026-07) を踏む
import { Temporal } from "temporal-polyfill/implementation";
import type { DigestIndex } from "#/shared/api/schemas";
import { useHovered } from "#/shared/lib/use-hovered";
import { activityCells, cellLabel, cellSummary } from "../model/activity-cells";
import type { ActivityCell } from "../model/activity-cells";
import styles from "./activity-log.module.css";

// activity-log.module.css の --space-half と、それを足した --cell の幅
const GAP_PX = 4;
const WEEK_PX = 16;
const MAX_WEEKS = 53;
const levels = [0, 1, 2, 3, 4] as const;

const monthMarks = (cells: ActivityCell[]) =>
  cells
    .filter((_, i) => i % 7 === 0)
    .map((sunday, week, sundays) => {
      const month = sunday.date.slice(5, 7);
      return week > 0 && month !== sundays[week - 1]?.date.slice(5, 7) ? `${Number(month)}月` : "";
    });

// 範囲は週の途中で始まり途中で終わるので、始まりの週の残り・間の週・終わりの週の頭の 3 つの矩形で囲む
const rangeParts = (cells: ActivityCell[]) => {
  const from = cells.findIndex((c) => c.inRange);
  const to = cells.findLastIndex((c) => c.inRange);
  if (from === -1) {
    return [];
  }
  const [fromWeek, fromDay] = [Math.floor(from / 7), from % 7];
  const [toWeek, toDay] = [Math.floor(to / 7), to % 7];
  const hasHead = fromDay > 0 && fromWeek < toWeek;
  const hasTail = toDay < 6 && fromWeek < toWeek;
  const bodyFrom = hasHead ? fromWeek + 1 : fromWeek;
  const bodyTo = hasTail ? toWeek - 1 : toWeek;
  const parts: { part: string; style: CSSProperties; head?: boolean; tail?: boolean }[] = [];
  if (hasHead) {
    parts.push({
      part: "head",
      style: { gridColumn: fromWeek + 1, gridRow: `${fromDay + 1} / 8` },
    });
  }
  if (bodyFrom <= bodyTo) {
    parts.push({
      part: "body",
      style: {
        gridColumn: `${bodyFrom + 1} / ${bodyTo + 2}`,
        gridRow: fromWeek === toWeek ? `${fromDay + 1} / ${toDay + 2}` : "1 / 8",
      },
      head: hasHead,
      tail: hasTail,
    });
  }
  if (hasTail) {
    parts.push({ part: "tail", style: { gridColumn: toWeek + 1, gridRow: `1 / ${toDay + 2}` } });
  }
  return parts;
};

// GridListItem は押す動作のない項目でホバーを止める
const CellFace = ({
  cell,
  label,
  onHover,
}: {
  cell: ActivityCell;
  label: string;
  onHover: (cell: ActivityCell | undefined) => void;
}) => {
  const hovered = useHovered({
    onHoverChange: (isHovered) => {
      onHover(isHovered ? cell : undefined);
    },
  });
  return (
    <span {...hovered} className={styles.face}>
      <span className="sr-only">{label}</span>
    </span>
  );
};

// ponytail: 索引を全件クライアントへ渡す。件数が増えたらサーバーで 1 年分に絞る
// 公開範囲は未ログインのタイムラインの範囲で、全期間を見られる管理者には意味がない
export const ActivityLog = ({ index, showRange }: { index: DigestIndex; showRange: boolean }) => {
  const ref = useRef<HTMLElement>(null);
  const pointing = useRef(false);
  const [view, setView] = useState<{ today: string; weeks: number }>();
  const [hovered, setHovered] = useState<ActivityCell>();
  const [focused, setFocused] = useState<ActivityCell>();

  // 幅はブラウザでしか分からず、今日もブラウザで決めれば日付の変わり目に SSR とずれない
  useEffect(() => {
    const today = Temporal.Now.plainDateISO("Asia/Tokyo").toString();
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      const weeks = Math.floor((width + GAP_PX) / WEEK_PX);
      setView({ today, weeks: Math.min(MAX_WEEKS, Math.max(1, weeks)) });
    });
    if (ref.current) {
      observer.observe(ref.current);
    }
    return () => {
      observer.disconnect();
    };
  }, []);

  if (index.digests.length === 0) {
    return null;
  }
  const log = view && activityCells(index, view.today, view.weeks);
  // 狭い画面で週を減らしても、合計は見出しのとおり 1 年分にする
  const total = view && activityCells(index, view.today, MAX_WEEKS).total;
  const active = hovered ?? focused;
  const labelOf = showRange ? cellLabel : cellSummary;
  const activeAt = log && active ? log.cells.findIndex((c) => c.date === active.date) : -1;

  return (
    <section ref={ref} aria-labelledby="activity-log-heading" className={styles.log}>
      <div className={styles.inner}>
        <h2 className={styles.heading} id="activity-log-heading">
          更新の記録
        </h2>
        <div className={styles.weeks}>
          {log && (
            <>
              <div aria-hidden="true" className={styles.months}>
                {monthMarks(log.cells).map((month, i) => (
                  <span key={i}>{month}</span>
                ))}
              </div>
              {/* GridList は既定のフォーカスキーを受けず、Tab で入ると最も古いマスに止まるため、今日へ移す */}
              <div
                className={styles.cells}
                onFocus={(e) => {
                  const entering = !e.currentTarget.contains(e.relatedTarget);
                  if (entering && !pointing.current) {
                    e.currentTarget
                      .querySelector<HTMLElement>(`[data-key="${view.today}"]`)
                      ?.focus();
                  }
                  pointing.current = false;
                }}
                onPointerDown={() => {
                  pointing.current = true;
                }}
              >
                <div aria-hidden="true" className={styles.overlay}>
                  {(showRange ? rangeParts(log.cells) : []).map(({ part, style, head, tail }) => (
                    <span
                      key={part}
                      className={styles.range}
                      data-after-head={head === true ? "" : undefined}
                      data-before-tail={tail === true ? "" : undefined}
                      data-part={part}
                      style={style}
                    />
                  ))}
                </div>
                <GridList
                  aria-label="更新の記録"
                  className={styles.grid}
                  layout="grid"
                  orientation="horizontal"
                >
                  {log.cells.map((cell) => (
                    <GridListItem
                      key={cell.date}
                      className={styles.cell}
                      data-level={cell.level}
                      id={cell.date}
                      textValue={labelOf(cell)}
                      onBlur={() => {
                        setFocused(undefined);
                      }}
                      onFocus={() => {
                        setFocused(cell);
                      }}
                    >
                      <CellFace cell={cell} label={labelOf(cell)} onHover={setHovered} />
                    </GridListItem>
                  ))}
                </GridList>
                {/* マスごとに読み上げ済みなので読み上げない */}
                <div aria-hidden="true" className={styles.overlay}>
                  {active && activeAt >= 0 && (
                    <span
                      className={styles.anchor}
                      style={{
                        gridColumn: Math.floor(activeAt / 7) + 1,
                        gridRow: (activeAt % 7) + 1,
                      }}
                    >
                      <span className={styles.panel}>{cellSummary(active)}</span>
                    </span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
        <div className={styles.field}>
          <p className={styles.total}>
            {total && `この 1 年で ${total.days} 日・${total.articles} 件`}
          </p>
          <div aria-hidden="true" className={styles.legend}>
            {showRange && (
              <>
                <span className={styles.rangeSwatch} />
                公開範囲
                <span className={styles.legendGap} />
              </>
            )}
            Less
            {levels.map((level) => (
              <span key={level} className={styles.swatch} data-level={level} />
            ))}
            More
          </div>
        </div>
      </div>
    </section>
  );
};
