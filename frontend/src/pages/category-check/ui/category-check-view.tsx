import { useEffect, useId, useRef, useState } from "react";
import {
  Button,
  Cell,
  Column,
  Label,
  Link,
  ProgressBar,
  Row,
  Slider,
  SliderThumb,
  SliderTrack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Table,
  TableBody,
  TableHeader,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";
import type { ArticleId, Category } from "#/shared/api";
import { category } from "#/shared/api/schemas";
import { failureMessage } from "#/shared/lib/failure-message";
import { categoryIcons } from "#/shared/ui/category-icons";
import { Chevron } from "#/shared/ui/chevron";
import { banIcon } from "#/shared/ui/icons/ban";
import { checkIcon } from "#/shared/ui/icons/check";
import { circleIcon } from "#/shared/ui/icons/circle";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { minusIcon } from "#/shared/ui/icons/minus";
import { ModalDialog } from "#/shared/ui/modal";
import { toast } from "#/shared/ui/toast";
import {
  applyStateOf,
  checkStates,
  isTooLong,
  nextSort,
  sortRows,
  stateOf,
  toPercent,
} from "../model/check";
import type {
  Answer,
  ApplyState,
  CheckArticle,
  CheckRow,
  CheckState,
  RejectReason,
  Sort,
  SortKey,
} from "../model/check";
import styles from "./category-check-view.module.css";
import { Report } from "./report";
import { shortNames } from "./short-names";

export interface Period {
  from: string;
  to: string;
}

interface CategoryChange {
  articleId: ArticleId;
  from: Category;
  category: Category;
}

interface ViewProps {
  initialPeriod: Period;
  onLoad: (period: Period) => Promise<CheckArticle[]>;
  onJudge: (articles: CheckArticle[]) => Promise<(Answer | "failed")[]>;
  onApply: (changes: CategoryChange[]) => Promise<{ articleId: ArticleId; reason: RejectReason }[]>;
  onDownload: (rows: CheckRow[], threshold: number) => void;
}

type View = "report" | "articles";

const views: { id: View; label: string }[] = [
  { id: "report", label: "まとめ" },
  { id: "articles", label: "記事ごと" },
];

type Phase = "idle" | "loading" | "judging" | "applying";

const JUDGE_BATCH = 10;
const APPLY_BATCH = 10;
const DEFAULT_THRESHOLD = 0.5;

const stateLabels: Record<CheckState, string> = {
  target: "しきい値以上",
  below: "しきい値未満",
  failed: "判定できず",
  same: "一致",
};

const stateIcons: Record<CheckState, string> = {
  target: circleIcon,
  below: minusIcon,
  failed: banIcon,
  same: "M5 9h14M5 15h14",
};

const applyLabels: Record<Exclude<ApplyState, "none">, string> = {
  pending: "反映待ち",
  sending: "反映してます",
  applied: "反映済み",
  rejected: "反映できず",
};

const applyIcons = { applied: checkIcon, rejected: "M18 6 6 18M6 6l12 12" };

const rejectLabels: Record<RejectReason, string> = {
  "not-reviewable": "対象外の記事",
  "category-changed": "ほかで変更済み",
  "same-category": "同じカテゴリ",
  unexpected: "想定外の失敗",
};

const sortKeys: SortKey[] = ["applied", "title", ...category.options, "status"];

const percent = (value: number) => `${toPercent(value)}%`;

const chunk = <T,>(items: T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

const PeriodForm = ({
  initial,
  busy,
  onRun,
}: {
  initial: Period;
  busy: boolean;
  onRun: (period: Period) => void;
}) => {
  const [period, setPeriod] = useState(initial);
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        onRun(period);
      }}
    >
      <label className={styles.field}>
        この日から
        <input
          className={styles.input}
          disabled={busy}
          max={period.to}
          required
          type="date"
          value={period.from}
          onChange={(e) => {
            setPeriod({ ...period, from: e.target.value });
          }}
        />
      </label>
      <label className={styles.field}>
        この日まで
        <input
          ref={(input) => {
            input?.setCustomValidity(isTooLong(period) ? "期間は 366 日以内にしてください" : "");
          }}
          className={styles.input}
          disabled={busy}
          min={period.from}
          required
          type="date"
          value={period.to}
          onChange={(e) => {
            setPeriod({ ...period, to: e.target.value });
          }}
        />
      </label>
      <Button className={styles.button} isDisabled={busy} type="submit">
        判定する
      </Button>
    </form>
  );
};

const Progress = ({ label, done, total }: { label: string; done: number; total: number }) => (
  <ProgressBar
    aria-label={label}
    className={styles.progress}
    maxValue={Math.max(total, 1)}
    value={done}
  >
    {({ percentage }) => (
      <>
        <span className={styles.progressText}>
          {label} {total > 0 && `${done} / ${total} 件`}
        </span>
        <span className={styles.track}>
          <span className={styles.fill} style={{ inlineSize: `${percentage ?? 0}%` }} />
        </span>
      </>
    )}
  </ProgressBar>
);

const IdleStatus = ({
  judged,
  total,
  onResume,
}: {
  judged: number;
  total: number | undefined;
  onResume: () => void;
}) => {
  if (total === undefined) {
    return (
      <p className={styles.statusText}>
        この期間に初めて載った記事を AI に判定させて、今のカテゴリと比べます
      </p>
    );
  }
  if (total === 0) {
    return <p className={styles.statusText}>この期間に初めて載った記事はありません</p>;
  }
  if (judged === total) {
    return <p className={styles.statusText}>{total} 件を判定しました</p>;
  }
  return (
    <>
      <p className={styles.statusText}>
        {total} 件のうち {judged} 件で止まってます
      </p>
      <Button className={styles.button} onPress={onResume}>
        続きを判定する
      </Button>
    </>
  );
};

const RunStatus = ({
  phase,
  judged,
  total,
  applying,
  stopping,
  onStop,
  onResume,
}: {
  phase: Phase;
  judged: number;
  total: number | undefined;
  applying: { done: number; total: number };
  stopping: boolean;
  onStop: () => void;
  onResume: () => void;
}) => (
  // 出し入れで表の位置が動かないよう、常に置いて場所を取っておく
  <div className={styles.runStatus}>
    {phase === "loading" && <Progress done={0} label="記事を集めてます" total={0} />}
    {phase === "judging" && (
      <>
        <Progress done={judged} label="判定してます" total={total ?? 0} />
        <Button className={styles.button} isDisabled={stopping} onPress={onStop}>
          中止
        </Button>
      </>
    )}
    {phase === "applying" && (
      <Progress done={applying.done} label="反映してます" total={applying.total} />
    )}
    {phase === "idle" && <IdleStatus judged={judged} total={total} onResume={onResume} />}
  </div>
);

const ThresholdInput = ({
  value,
  disabled,
  onChange,
}: {
  value: number;
  disabled: boolean;
  onChange: (value: number) => void;
}) => {
  const [draft, setDraft] = useState<string>();
  return (
    <span className={styles.thresholdValue}>
      <input
        aria-label="しきい値 (%)"
        className={styles.input}
        disabled={disabled}
        max={100}
        min={0}
        required
        step={1}
        type="number"
        value={draft ?? toPercent(value)}
        onBlur={() => {
          setDraft(undefined);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          if (e.target.validity.valid) {
            onChange(e.target.valueAsNumber / 100);
          }
        }}
      />
      <span aria-hidden>%</span>
    </span>
  );
};

const Filter = ({
  counts,
  shown,
  onChange,
}: {
  counts: Record<CheckState, number>;
  shown: CheckState[];
  onChange: (shown: CheckState[]) => void;
}) => (
  <ToggleButtonGroup
    aria-label="表に出す結果"
    className={styles.filter}
    selectedKeys={shown}
    selectionMode="multiple"
    onSelectionChange={(keys) => {
      onChange(checkStates.filter((s) => keys.has(s)));
    }}
  >
    {checkStates.map((s) => (
      <ToggleButton key={s} className={styles.filterItem} data-state={s} id={s}>
        <LineIcon className={styles.stateIcon} d={stateIcons[s]} size={14} />
        <span className={styles.steadyLabel} data-text={stateLabels[s]}>
          {stateLabels[s]}
        </span>
        <span className={styles.filterCount}>{counts[s]}</span>
      </ToggleButton>
    ))}
  </ToggleButtonGroup>
);

const Judgement = ({ state }: { state: CheckState }) => (
  <span className={styles.mark} data-state={state} title={stateLabels[state]}>
    <LineIcon className={styles.stateIcon} d={stateIcons[state]} size={14} />
    <span className="sr-only">{stateLabels[state]}</span>
  </span>
);

const ApplyMark = ({ state }: { state: Exclude<ApplyState, "none"> }) => (
  <span className={styles.mark} data-state={state} title={applyLabels[state]}>
    {state === "sending" && <span aria-hidden className={styles.spinner} />}
    {(state === "applied" || state === "rejected") && (
      <LineIcon className={styles.stateIcon} d={applyIcons[state]} size={14} />
    )}
    <span className="sr-only">{applyLabels[state]}</span>
  </span>
);

const HeatCell = ({ row, value }: { row: CheckRow; value: Category }) => {
  const { answer } = row;
  const probability = answer === "failed" ? 0 : answer.probabilities[value];
  const chosen = answer !== "failed" && answer.choice === value;
  return (
    <span
      className={styles.heat}
      data-choice={chosen ? "" : undefined}
      data-current={row.category === value ? "" : undefined}
      style={{ ["--probability" as string]: probability }}
    >
      {answer === "failed" ? "—" : percent(probability)}
      {row.category === value && <span className="sr-only"> 今のカテゴリ</span>}
      {chosen && <span className="sr-only"> AI の判定</span>}
    </span>
  );
};

const Legend = () => (
  <p className={styles.legend}>
    <span className={styles.legendItem}>
      <span aria-hidden className={styles.scale}>
        {[0, 0.25, 0.5, 0.75, 1].map((p) => (
          <span key={p} className={styles.swatch} style={{ ["--probability" as string]: p }} />
        ))}
      </span>
      濃いほど確率が高い
    </span>
    <span className={styles.legendItem}>
      <span aria-hidden className={styles.swatch} data-current="" />
      今のカテゴリ
    </span>
    <span className={styles.legendItem}>
      <span>
        <b>太字</b>は AI の判定
      </span>
    </span>
  </p>
);

const ResultTable = ({
  rows,
  threshold,
  applying,
  allSame,
  sort,
  onSort,
}: {
  rows: CheckRow[];
  threshold: number;
  applying: boolean;
  allSame: boolean;
  sort: Sort | undefined;
  onSort: (sort: Sort | undefined) => void;
}) => (
  <Table
    aria-label="判定の結果"
    className={styles.table}
    sortDescriptor={
      sort && { column: sort.key, direction: sort.descending ? "descending" : "ascending" }
    }
    onSortChange={({ column }) => {
      const key = sortKeys.find((k) => k === column);
      if (key !== undefined) {
        onSort(nextSort(sort, key));
      }
    }}
  >
    <TableHeader className={styles.header}>
      <Column allowsSorting className={styles.column} data-column="applied" id="applied">
        <span className={styles.columnLabel}>
          反映
          <Chevron className={styles.sortIcon} size={14} />
        </span>
      </Column>
      <Column allowsSorting className={styles.column} data-column="title" id="title" isRowHeader>
        <span className={styles.columnLabel}>
          記事
          <Chevron className={styles.sortIcon} size={14} />
        </span>
      </Column>
      {category.options.map((c) => {
        const Icon = categoryIcons[c];
        return (
          <Column
            key={c}
            allowsSorting
            className={styles.column}
            data-column="category"
            id={c}
            textValue={c}
          >
            <span className={styles.categoryLabel} title={c}>
              <span className={styles.columnLabel}>
                <Icon className={styles.categoryIcon} role="none" size={16} />
                <Chevron className={styles.sortIcon} size={14} />
              </span>
              <span aria-hidden className={styles.shortName}>
                {shortNames[c]}
              </span>
              <span className="sr-only">{c}</span>
            </span>
          </Column>
        );
      })}
      <Column allowsSorting className={styles.column} data-column="status" id="status">
        <span className={styles.columnLabel}>
          判定
          <Chevron className={styles.sortIcon} size={14} />
        </span>
      </Column>
    </TableHeader>
    <TableBody
      renderEmptyState={() => (
        <p className={styles.empty}>
          {allSame ? "すべて今のカテゴリと一致してます" : "この絞り込みに入る記事はありません"}
        </p>
      )}
    >
      {rows.map((row) => {
        const applied = applyStateOf(row, threshold);
        return (
          <Row key={row.id} className={styles.row} id={row.id}>
            <Cell className={styles.cell} data-column="applied">
              {applied !== "none" && (applied !== "pending" || applying) && (
                <ApplyMark state={applied} />
              )}
            </Cell>
            <Cell className={styles.cell} data-column="title">
              <span className={styles.article}>
                <Link
                  className={styles.title}
                  href={row.url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <span title={row.title}>{row.title}</span>
                </Link>
                {row.applied !== undefined &&
                  row.applied !== "applied" &&
                  row.applied !== "sending" && (
                    <span className={styles.note}>{rejectLabels[row.applied]}</span>
                  )}
              </span>
            </Cell>
            {category.options.map((c) => (
              <Cell key={c} className={styles.cell} data-column="category">
                <HeatCell row={row} value={c} />
              </Cell>
            ))}
            <Cell className={styles.cell} data-column="status">
              <Judgement state={stateOf(row, threshold)} />
            </Cell>
          </Row>
        );
      })}
    </TableBody>
  </Table>
);

const ConfirmDialog = ({
  count,
  onConfirm,
  onClose,
}: {
  count: number;
  onConfirm: () => void;
  onClose: () => void;
}) => {
  const headingId = useId();
  // フェードアウトの間もボタンは残り、もう一度押すと反映が並行して走る
  const confirmed = useRef(false);
  return (
    <ModalDialog className={styles.modal} labelledBy={headingId} onClose={onClose}>
      {({ close }) => (
        <div className={styles.modalBody}>
          <h2 className={styles.modalTitle} id={headingId}>
            {count} 件のカテゴリを AI の判定に変える
          </h2>
          <p className={styles.modalText}>
            公開中のページにもすぐ出ます。まとめて元に戻せないので、先に CSV
            を保存しておくと、今のカテゴリの控えになります。
          </p>
          <div className={styles.modalActions}>
            <Button className={styles.button} onPress={close}>
              やめる
            </Button>
            <Button
              className={styles.button}
              onPress={() => {
                if (confirmed.current) {
                  return;
                }
                confirmed.current = true;
                onConfirm();
                close();
              }}
            >
              反映する
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
};

export const CategoryCheckView = ({
  initialPeriod,
  onLoad,
  onJudge,
  onApply,
  onDownload,
}: ViewProps) => {
  const [phase, setPhase] = useState<Phase>("idle");
  const [articles, setArticles] = useState<CheckArticle[]>();
  const [rows, setRows] = useState<CheckRow[]>([]);
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [shown, setShown] = useState<CheckState[]>(() => checkStates.filter((s) => s !== "same"));
  const [view, setView] = useState<View>("report");
  const [sort, setSort] = useState<Sort>();
  const [applying, setApplying] = useState({ done: 0, total: 0 });
  const [confirming, setConfirming] = useState(false);
  const [stopping, setStopping] = useState(false);
  const stopped = useRef(false);
  // 画面を離れた後も判定を続けると、結果を見られないまま無料枠を使う
  useEffect(() => {
    stopped.current = false;
    return () => {
      stopped.current = true;
    };
  }, []);

  const judge = async (targets: CheckArticle[]) => {
    setStopping(false);
    setPhase("judging");
    try {
      for (const batch of chunk(targets, JUDGE_BATCH)) {
        if (stopped.current) {
          break;
        }
        // oxlint-disable-next-line no-await-in-loop -- 並べて送ると、中止しても残りの判定が止まらない
        const answers = await onJudge(batch);
        setRows((prev) => [
          ...prev,
          ...batch.map((article, i) => ({ ...article, answer: answers[i] ?? ("failed" as const) })),
        ]);
      }
    } catch (error) {
      toast.error(failureMessage(error, "判定"));
    }
    setPhase("idle");
  };

  const run = async (period: Period) => {
    stopped.current = false;
    setPhase("loading");
    setArticles(undefined);
    setRows([]);
    try {
      const loaded = await onLoad(period);
      setArticles(loaded);
      await judge(loaded);
    } catch (error) {
      toast.error(failureMessage(error, "取得"));
      setPhase("idle");
    }
  };

  const apply = async (targets: { id: ArticleId; category: Category; choice: Category }[]) => {
    let done = 0;
    let rejected = 0;
    setView("articles");
    setShown((prev) => checkStates.filter((s) => s === "target" || prev.includes(s)));
    setPhase("applying");
    setApplying({ done, total: targets.length });
    try {
      for (const batch of chunk(targets, APPLY_BATCH)) {
        const sent = new Set(batch.map((t) => t.id));
        setRows((prev) => prev.map((r) => (sent.has(r.id) ? { ...r, applied: "sending" } : r)));
        // oxlint-disable-next-line no-await-in-loop -- 途中で失敗したら残りを送らず、どこまで変わったかを示す
        const failed = await onApply(
          batch.map((t) => ({ articleId: t.id, from: t.category, category: t.choice })),
        );
        const reasons = new Map(failed.map((f) => [f.articleId, f.reason]));
        setRows((prev) =>
          prev.map((r) =>
            sent.has(r.id) ? { ...r, applied: reasons.get(r.id) ?? ("applied" as const) } : r,
          ),
        );
        done += batch.length;
        rejected += failed.length;
        setApplying({ done, total: targets.length });
      }
    } catch (error) {
      setRows((prev) =>
        prev.map((r) => (r.applied === "sending" ? { ...r, applied: undefined } : r)),
      );
      toast.error(failureMessage(error, "反映"));
    }
    if (done > rejected) {
      toast.success(`${done - rejected} 件を反映しました`);
    }
    if (rejected > 0) {
      toast.error(`${rejected} 件は反映できませんでした。表の記事の横にある理由を確かめてください`);
    }
    setPhase("idle");
  };

  const counts = { target: 0, below: 0, failed: 0, same: 0 };
  for (const row of rows) {
    counts[stateOf(row, threshold)] += 1;
  }
  // 反映の印で並べたままだと、終わった行から動いて目で追えない
  const sorted = sortRows(
    rows,
    phase === "applying" && sort?.key === "applied" ? undefined : sort,
    threshold,
  );
  const targets = sorted.flatMap((row) =>
    row.answer !== "failed" && applyStateOf(row, threshold) === "pending"
      ? [{ id: row.id, category: row.category, choice: row.answer.choice }]
      : [],
  );
  const busy = phase !== "idle";

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <h1 className={styles.heading}>AI の判定とのズレ</h1>
        <PeriodForm
          busy={busy}
          initial={initialPeriod}
          onRun={(period) => {
            void run(period);
          }}
        />
        <RunStatus
          applying={applying}
          judged={rows.length}
          phase={phase}
          stopping={stopping}
          total={articles?.length}
          onResume={() => {
            stopped.current = false;
            void judge(articles?.slice(rows.length) ?? []);
          }}
          onStop={() => {
            stopped.current = true;
            setStopping(true);
          }}
        />
        {rows.length > 0 && (phase === "idle" || phase === "applying") && (
          <>
            <div className={styles.tools}>
              <Slider
                className={styles.threshold}
                formatOptions={{ style: "percent" }}
                isDisabled={busy}
                maxValue={1}
                minValue={0}
                step={0.01}
                value={threshold}
                onChange={setThreshold}
              >
                {/* oxlint-disable-next-line jsx-a11y/label-has-associated-control -- Slider が aria-labelledby でつまみに結ぶ */}
                <Label className={styles.thresholdLabel}>しきい値</Label>
                <SliderTrack className={styles.range}>
                  <span className={styles.rangeFill} style={{ inlineSize: percent(threshold) }} />
                  <SliderThumb className={styles.thumb} />
                </SliderTrack>
                <ThresholdInput disabled={busy} value={threshold} onChange={setThreshold} />
              </Slider>
              <div className={styles.actions}>
                <Button
                  className={styles.button}
                  isDisabled={busy}
                  onPress={() => {
                    onDownload(rows, threshold);
                  }}
                >
                  CSV を保存
                </Button>
                <Button
                  className={`${styles.button} ${styles.apply}`}
                  isDisabled={busy || targets.length === 0}
                  onPress={() => {
                    setConfirming(true);
                  }}
                >
                  {phase === "applying" ? applying.total : targets.length} 件を反映
                </Button>
              </div>
            </div>
            <Tabs
              className={styles.tabs}
              selectedKey={view}
              onSelectionChange={(key) => {
                setView(key === "articles" ? "articles" : "report");
              }}
            >
              <TabList aria-label="結果の見方" className={styles.tabList}>
                {views.map(({ id, label }) => (
                  <Tab key={id} className={styles.tab} id={id}>
                    <span className={styles.steadyLabel} data-text={label}>
                      {label}
                    </span>
                  </Tab>
                ))}
              </TabList>
              <TabPanel className={styles.panel} id="report">
                <Report rows={rows} threshold={threshold} />
              </TabPanel>
              <TabPanel className={styles.panel} id="articles">
                <Filter counts={counts} shown={shown} onChange={setShown} />
                <div className={styles.legendRow}>
                  <Legend />
                  <Button
                    className={`${styles.button} ${styles.reset}`}
                    isDisabled={sort === undefined}
                    onPress={() => {
                      setSort(undefined);
                    }}
                  >
                    並びを戻す
                  </Button>
                </div>
                <ResultTable
                  allSame={counts.same === rows.length}
                  applying={phase === "applying"}
                  rows={sorted.filter((r) => shown.includes(stateOf(r, threshold)))}
                  sort={sort}
                  threshold={threshold}
                  onSort={setSort}
                />
              </TabPanel>
            </Tabs>
          </>
        )}
      </div>
      {confirming && (
        <ConfirmDialog
          count={targets.length}
          onClose={() => {
            setConfirming(false);
          }}
          onConfirm={() => {
            void apply(targets);
          }}
        />
      )}
    </div>
  );
};
