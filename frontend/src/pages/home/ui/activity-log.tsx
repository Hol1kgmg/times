import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useFocusVisible, useHover } from "react-aria";
import { GridList, GridListItem } from "react-aria-components";
// 既定の入口は実行環境の Temporal を優先し、Workers が壊れた Temporal を出した障害 (2026-07) を踏む
import { Temporal } from "temporal-polyfill/implementation";
import type { DigestIndex } from "#/shared/api/schemas";
import { formatEntryDate } from "#/shared/lib/entry-date";
import { useHovered } from "#/shared/lib/use-hovered";
import { activityCells, cellLabel, cellSummary } from "../model/activity-cells";
import type { ActivityCell } from "../model/activity-cells";
import styles from "./activity-log.module.css";

// activity-log.module.css の --space-half と、それを足した --cell の幅
const GAP_PX = 4;
const WEEK_PX = 16;
const MAX_WEEKS = 53;
// パネルの半分 (約 60px) が余白 (--space-4) を越えてはみ出す端の列の数
const EDGE_WEEKS = 3;
const levels = [0, 1, 2, 3, 4] as const;
// activity-log.module.css の reveal の長さと、週ごとにずらす間隔
const REVEAL_MS = 200;
const REVEAL_STEP_MS = 10;

const edgeOf = (week: number, weeks: number) => {
  if (week < EDGE_WEEKS) {
    return "start";
  }
  if (week >= weeks - EDGE_WEEKS) {
    return "end";
  }
  return "middle";
};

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
  onTap,
}: {
  cell: ActivityCell;
  label: string;
  onHover: (cell: ActivityCell) => void;
  onTap: (cell: ActivityCell) => void;
}) => {
  // 離れたときは消さず、マス目の外へ出たときに消す。隙間で消えて出し直すとちらつく
  const hovered = useHovered({
    onHoverStart: () => {
      onHover(cell);
    },
  });
  return (
    <span
      {...hovered}
      className={styles.face}
      // スクロールのドラッグは pointercancel で終わるので、ここに来るのはタップだけ
      onPointerUp={(e) => {
        if (e.pointerType !== "mouse") {
          onTap(cell);
        }
      }}
    >
      <span className="sr-only">{label}</span>
    </span>
  );
};

// ponytail: 索引を全件クライアントへ渡す。件数が増えたらサーバーで 1 年分に絞る
// 公開範囲は未ログインのタイムラインの範囲で、全期間を見られる管理者には意味がない
export const ActivityLog = ({ index, showRange }: { index?: DigestIndex; showRange: boolean }) => {
  const ref = useRef<HTMLElement>(null);
  const [view, setView] = useState<{ today: string; weeks: number }>();
  const [hovered, setHovered] = useState<ActivityCell>();
  const [focused, setFocused] = useState<ActivityCell>();
  const [tapped, setTapped] = useState<ActivityCell>();
  const cellsRef = useRef<HTMLDivElement>(null);
  // blur も useInteractOutside (click) も、iOS Safari では押せない所のタップで届かない
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!(e.target instanceof Node && cellsRef.current?.contains(e.target) === true)) {
        setTapped(undefined);
      }
    };
    document.addEventListener("pointerdown", close, true);
    return () => {
      document.removeEventListener("pointerdown", close, true);
    };
  }, []);
  // ヒーローが窓の高さを取るので、描いた時点ではまだ画面の外にある
  const [seen, setSeen] = useState(false);
  // クリックでもマスにフォーカスが来るので、パネルはキーボードのフォーカスでだけ出す
  const { isFocusVisible } = useFocusVisible();
  const { hoverProps: cellsHover } = useHover({
    onHoverEnd: () => {
      setHovered(undefined);
    },
  });

  // 幅はブラウザでしか分からず、今日もブラウザで決めれば日付の変わり目に SSR とずれない
  useEffect(() => {
    const today = Temporal.Now.plainDateISO("Asia/Tokyo").toString();
    const observer = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      const weeks = Math.floor((width + GAP_PX) / WEEK_PX);
      setView({ today, weeks: Math.min(MAX_WEEKS, Math.max(1, weeks)) });
    });
    const visibility = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          visibility.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    if (ref.current) {
      observer.observe(ref.current);
      visibility.observe(ref.current);
    }
    return () => {
      observer.disconnect();
      visibility.disconnect();
    };
  }, []);

  const log = useMemo(
    () => view && index && activityCells(index, view.today, view.weeks),
    [index, view],
  );
  // 狭い画面で週を減らしても、合計は見出しのとおり 1 年分にする
  const total = useMemo(
    () => view && index && activityCells(index, view.today, MAX_WEEKS).total,
    [index, view],
  );
  const labelOf = showRange ? cellLabel : cellSummary;
  // ホバーのたびに数百のマスを描き直すと、マスの枠が一瞬遅れて付く
  const grid = useMemo(
    () =>
      log && (
        <GridList
          aria-label="Contributions Calendar"
          className={styles.grid}
          layout="grid"
          orientation="horizontal"
        >
          {log.cells.map((cell, i) => (
            <GridListItem
              key={cell.date}
              className={styles.cell}
              data-level={cell.level}
              id={cell.date}
              style={{ animationDelay: `${Math.floor(i / 7) * REVEAL_STEP_MS}ms` }}
              textValue={labelOf(cell)}
              onBlur={() => {
                setFocused(undefined);
              }}
              onFocus={() => {
                setFocused(cell);
              }}
            >
              <CellFace
                cell={cell}
                label={labelOf(cell)}
                onHover={(c) => {
                  setHovered(c);
                  setTapped(undefined);
                  setFocused(undefined);
                }}
                onTap={(c) => {
                  setTapped(c);
                  setFocused(undefined);
                }}
              />
            </GridListItem>
          ))}
        </GridList>
      ),
    [log, labelOf],
  );

  // hovered はマス目の隙間でも残るので、後から来たキーボードのフォーカスを優先する
  const active = isFocusVisible && focused ? focused : (tapped ?? hovered);
  const activeAt = log && active ? log.cells.findIndex((c) => c.date === active.date) : -1;
  const activeWeek = Math.floor(activeAt / 7);
  const edge = view && edgeOf(activeWeek, view.weeks);
  // マスが出そろう前に枠だけ浮くと、どこを囲んでいるか分からない
  const rangeDelay = view ? (view.weeks - 1) * REVEAL_STEP_MS + REVEAL_MS : 0;

  return (
    <section
      ref={ref}
      aria-busy={log === undefined}
      aria-labelledby="activity-log-heading"
      className={styles.log}
      data-seen={seen ? "" : undefined}
    >
      <div className={styles.inner}>
        <h2 className={styles.heading} id="activity-log-heading">
          Contributions Calendar
        </h2>
        <div className={styles.weeks}>
          <div aria-hidden="true" className={styles.months}>
            {log && monthMarks(log.cells).map((month, i) => <span key={i}>{month}</span>)}
          </div>
          <div className={styles.stage}>
            {log === undefined && <span aria-hidden="true" className={styles.spinner} />}
            {log && (
              <>
                {/* GridList は既定のフォーカスキーを受けず、Tab で入ると最も古いマスに止まるため、今日へ移す */}
                <div
                  {...cellsHover}
                  ref={cellsRef}
                  className={styles.cells}
                  onFocus={(e) => {
                    const entering = !e.currentTarget.contains(e.relatedTarget);
                    if (entering && e.target.matches(":focus-visible")) {
                      e.currentTarget
                        .querySelector<HTMLElement>(`[data-key="${view?.today}"]`)
                        ?.focus();
                    }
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
                        style={{ ...style, animationDelay: `${rangeDelay}ms` }}
                      />
                    ))}
                  </div>
                  {grid}
                  {/* マスごとに読み上げ済みなので読み上げない */}
                  <div aria-hidden="true" className={styles.overlay}>
                    {active && activeAt >= 0 && (
                      <span
                        className={styles.anchor}
                        style={{
                          translate: `calc(${activeWeek} * var(--step)) calc(${activeAt % 7} * var(--step))`,
                        }}
                      >
                        <span className={styles.panel} data-edge={edge}>
                          <span className={styles.panelDate}>{formatEntryDate(active.date)}</span>
                          <span className={styles.panelRow}>
                            載せた記事
                            <span className={styles.panelCount}>{active.count} 件</span>
                          </span>
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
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
